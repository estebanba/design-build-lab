import { existsSync, statSync } from "node:fs";
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { Router, type Request } from "express";
import { z } from "zod";
import { PROJECTS } from "../config.js";
import { LabError, parseLab, runLab } from "../python.js";
import { PROJECT_ID, wrap, type Handler } from "./common.js";

/** Design variants: named sets of input values, kept as JSON files in the project folder
 * (projects/<id>/variants/<variant>.json), so git versions them with the project. Each save appends a numbered
 * version with a note; nothing is overwritten, and any version can be built again (the model is never stored,
 * the build script makes it from the values: decision B1). */
export const variants = Router();

const VARIANT_ID = /^[a-z0-9][a-z0-9-]{0,59}$/;

const Values = z.record(z.string().regex(/^[a-z][a-z0-9_]*$/), z.union([z.number().finite(), z.string().max(40)]));
// `at` is read leniently (a hand-edited file may hold any text: the app shows it as written) and written as ISO
const Version = z.object({ v: z.number().int().positive(), at: z.string(), message: z.string().max(300), values: Values });
const VariantFile = z.object({ name: z.string().min(1).max(80), notes: z.string().max(2000).default(""), versions: z.array(Version).min(1) });
type VariantFile = z.infer<typeof VariantFile>;


/** What a project's inputs allow, from its build.py (`describe`). */
export interface ParamRule { key: string; label: string; type: "number" | "choice"; min?: number | null; max?: number | null; choices?: string[] | null }

/** The values a variant may hold: only the project's inputs, numbers within their range, choices from their
 * list. A value the build would refuse is refused here, at save, rather than on a later load (review L21). */
export function checkValues(values: Record<string, number | string>, params: ParamRule[]): string[] {
  const byKey = new Map(params.map((p) => [p.key, p]));
  const problems: string[] = [];
  for (const [k, v] of Object.entries(values)) {
    const p = byKey.get(k);
    if (!p) problems.push(`${k} is not an input of this project`);
    else if (p.type === "choice") {
      if (!p.choices?.includes(String(v))) problems.push(`${p.label}: ${v} is not one of ${p.choices?.join(", ")}`);
    } else if (typeof v !== "number") problems.push(`${p.label}: ${v} is not a number`);
    else if ((p.min != null && v < p.min) || (p.max != null && v > p.max)) problems.push(`${p.label}: ${v} is outside ${p.min ?? "…"} to ${p.max ?? "…"}`);
  }
  return problems;
}

/** The inputs of a project, asked of the Python once per change of its build.py (a save shouldn't cost a
 * Python start each time). Replaceable in tests. */
const described = new Map<string, { mtime: number; params: ParamRule[] }>();
export const lookup = {
  async params(id: string): Promise<ParamRule[]> {
    const mtime = statSync(path.join(PROJECTS, id, "build.py")).mtimeMs;
    const hit = described.get(id);
    if (hit && hit.mtime === mtime) return hit.params;
    const params = parseLab<{ params: ParamRule[] }>(await runLab(["describe", id])).params ?? [];
    described.set(id, { mtime, params });
    return params;
  },
};
async function validate(req: Request, values: Record<string, number | string>) {
  const problems = checkValues(values, await lookup.params(String(req.params.id)));
  if (problems.length) throw new LabError(422, `these values don't fit the project's inputs: ${problems.join("; ")}`);
}

/** Every write goes through one queue: a save reads the file, appends and writes it back, so two saves at
 * once (two tabs, a double click) would otherwise both read the old file and one version would be lost, and
 * two creates with the same name would both pick the same id. One user, few writes: a single queue is enough. */
let queue: Promise<unknown> = Promise.resolve();
const serial = <T,>(f: () => Promise<T>): Promise<T> => {
  const run = queue.then(f, f);
  queue = run.catch(() => undefined);
  return run;
};
const writing = (h: Handler): Handler => (req, res) => serial(() => h(req, res));

/** The variants folder of a parametric project (it must have a build.py). */
function folder(req: Request): string {
  const id = String(req.params.id);
  if (!PROJECT_ID.test(id)) throw new LabError(400, "bad project id");
  if (!existsSync(path.join(PROJECTS, id, "build.py"))) throw new LabError(404, `no parametric project ${id}`);
  return path.join(PROJECTS, id, "variants");
}
function variantId(req: Request): string {
  const v = String(req.params.vid);
  if (!VARIANT_ID.test(v)) throw new LabError(400, "bad variant id");
  return v;
}

const slug = (name: string) =>
  name.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "variant";

async function readVariant(file: string): Promise<VariantFile> {
  const parsed = VariantFile.safeParse(JSON.parse(await readFile(file, "utf8")));
  if (!parsed.success) throw new LabError(500, `variant file ${path.basename(file)} is not valid`, parsed.error.message);
  return parsed.data;
}
/** Written whole to a temporary file, then renamed: a crash never leaves half a file. Keys sorted, two-space
 * indent and a final newline, so git diffs stay small and readable. */
async function writeVariant(file: string, data: VariantFile) {
  const sorted = { ...data, versions: data.versions.map((v) => ({ ...v, values: Object.fromEntries(Object.entries(v.values).sort(([a], [b]) => a.localeCompare(b))) })) };
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmp, JSON.stringify(sorted, null, 2) + "\n");
  await rename(tmp, file);
}
const out = (id: string, data: VariantFile) => ({ id, ...data });

variants.get(
  "/projects/:id/variants",
  wrap(async (req, res) => {
    const dir = folder(req);
    if (!existsSync(dir)) return void res.json({ variants: [], invalid: [] });
    const files = (await readdir(dir)).filter((f) => f.endsWith(".json") && VARIANT_ID.test(f.slice(0, -5)));
    // one unreadable file (a bad merge, a hand edit) is named, the others are still listed
    const read = await Promise.all(files.map(async (f) => {
      try {
        return { ok: out(f.slice(0, -5), await readVariant(path.join(dir, f))) };
      } catch (e) {
        return { bad: { file: f, error: e instanceof SyntaxError ? "not valid JSON" : e instanceof LabError ? (e.detail ?? e.message).split("\n")[0] : String(e) } };
      }
    }));
    const list = read.flatMap((r) => ("ok" in r && r.ok ? [r.ok] : []));
    list.sort((a, b) => a.name.localeCompare(b.name));
    res.json({ variants: list, invalid: read.flatMap((r) => ("bad" in r && r.bad ? [r.bad] : [])) });
  }),
);

const Create = z.object({ name: z.string().trim().min(1).max(80), notes: z.string().max(2000).default(""), message: z.string().max(300).default(""), values: Values });

variants.post(
  "/projects/:id/variants",
  wrap(writing(async (req, res) => {
    const dir = folder(req);
    const body = Create.safeParse(req.body);
    if (!body.success) throw new LabError(400, "bad variant", body.error.message);
    await validate(req, body.data.values);
    await mkdir(dir, { recursive: true });
    // the name is the only label people see: two variants may not share one (review B31)
    const norm = (n: string) => n.trim().toLowerCase().replace(/\s+/g, " ");
    for (const f of (await readdir(dir)).filter((f) => f.endsWith(".json"))) {
      const other = await readVariant(path.join(dir, f)).catch(() => null);
      if (other && norm(other.name) === norm(body.data.name)) throw new LabError(409, `a variant named ${other.name} exists`);
    }
    let id = slug(body.data.name);
    for (let n = 2; existsSync(path.join(dir, `${id}.json`)); n++) id = `${slug(body.data.name).slice(0, 46)}-${n}`;
    const data: VariantFile = {
      name: body.data.name,
      notes: body.data.notes,
      versions: [{ v: 1, at: new Date().toISOString(), message: body.data.message || "first version", values: body.data.values }],
    };
    await writeVariant(path.join(dir, `${id}.json`), data);
    res.status(201).json(out(id, data));
  })),
);

const Save = z.object({ message: z.string().max(300).default(""), values: Values });

variants.post(
  "/projects/:id/variants/:vid/versions",
  wrap(writing(async (req, res) => {
    const file = path.join(folder(req), `${variantId(req)}.json`);
    if (!existsSync(file)) throw new LabError(404, "no such variant");
    const body = Save.safeParse(req.body);
    if (!body.success) throw new LabError(400, "bad version", body.error.message);
    await validate(req, body.data.values);
    const data = await readVariant(file);
    const last = data.versions[data.versions.length - 1];
    const same = JSON.stringify(Object.entries(last.values).sort()) === JSON.stringify(Object.entries(body.data.values).sort());
    if (same) throw new LabError(409, "nothing changed since the last version");
    data.versions.push({ v: last.v + 1, at: new Date().toISOString(), message: body.data.message || `version ${last.v + 1}`, values: body.data.values });
    await writeVariant(file, data);
    res.status(201).json(out(variantId(req), data));
  })),
);

const Edit = z.object({ name: z.string().trim().min(1).max(80).optional(), notes: z.string().max(2000).optional() });

variants.patch(
  "/projects/:id/variants/:vid",
  wrap(writing(async (req, res) => {
    const file = path.join(folder(req), `${variantId(req)}.json`);
    if (!existsSync(file)) throw new LabError(404, "no such variant");
    const body = Edit.safeParse(req.body);
    if (!body.success) throw new LabError(400, "bad edit", body.error.message);
    const data = { ...(await readVariant(file)), ...body.data };
    await writeVariant(file, data);
    res.json(out(variantId(req), data));
  })),
);

/** Removes the file; its history stays in git once it was committed. */
variants.delete(
  "/projects/:id/variants/:vid",
  wrap(writing(async (req, res) => {
    const file = path.join(folder(req), `${variantId(req)}.json`);
    if (!existsSync(file)) throw new LabError(404, "no such variant");
    await rm(file);
    res.status(204).end();
  })),
);
