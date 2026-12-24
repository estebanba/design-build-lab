import { existsSync } from "node:fs";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { Router } from "express";
import { z } from "zod";
import { reachable, runInBlender, scripts } from "../blender.js";
import { CACHE, PROJECTS } from "../config.js";
import { LabError, parseLab, runLab } from "../python.js";
import { BUILD_ID, IFC_FILE, projectId, wrap } from "./common.js";

/** Editing a parametric project in Bonsai and bringing the changes back as input values.
 *
 * "Edit in Bonsai" copies a build's IFC to projects/<id>/models/<id>-bonsai.ifc (git-ignored, like every model)
 * and records the inputs it was built from next to it; Bonsai opens the copy, never the build cache. "Bring
 * back" asks Bonsai to save that copy (only when it is the file open there), then `lab.workbench sync` works out
 * which input values explain the changes (lab/workbench/sync.py), always measured from the inputs the copy was
 * built from. The app puts them into the inputs as one step, so they can be undone; what no input expresses is
 * listed. */
export const bonsai = Router();

const files = (id: string) => {
  const dir = path.join(PROJECTS, id, "models");
  return { dir, ifc: path.join(dir, `${id}-bonsai.ifc`), base: path.join(dir, `${id}-bonsai.base.ifc`), meta: path.join(dir, `${id}-bonsai.json`) };
};
type Meta = { values: Record<string, number | string>; build: string; at: string; synced?: string };
const readMeta = async (f: string): Promise<Meta | null> => (existsSync(f) ? (JSON.parse(await readFile(f, "utf8")) as Meta) : null);

bonsai.get(
  "/projects/:id/bonsai",
  wrap(async (req, res) => {
    const { ifc, meta } = files(projectId(req));
    const m = await readMeta(meta);
    res.json({ exists: existsSync(ifc) && !!m, file: path.basename(ifc), at: m?.at ?? null, synced: m?.synced ?? null });
  }),
);

const Copy = z.object({
  build: z.string().regex(BUILD_ID),
  file: z.string().regex(IFC_FILE),
  values: z.record(z.string().regex(/^[a-z][a-z0-9_]*$/), z.union([z.number().finite(), z.string().max(40)])),
  fresh: z.boolean().default(false),
});

/** Opens the working copy in Bonsai; makes it from this build first when there is none, or when `fresh`. */
bonsai.post(
  "/projects/:id/bonsai/edit",
  wrap(async (req, res) => {
    const id = projectId(req);
    const b = Copy.safeParse(req.body);
    if (!b.success) throw new LabError(400, "bad request", b.error.message);
    const { ifc, base, meta, dir } = files(id);
    let made = false;
    if (b.data.fresh || !existsSync(ifc) || !existsSync(meta)) {
      const src = path.join(CACHE, id, b.data.build, b.data.file);
      if (!existsSync(src)) throw new LabError(404, "that build is no longer in the cache: rebuild first");
      await mkdir(dir, { recursive: true });
      await copyFile(src, ifc);
      await copyFile(src, base); // the copy as it was made: ifcdiff compares against it on Bring back
      await writeFile(meta, JSON.stringify({ values: b.data.values, build: b.data.build, at: new Date().toISOString() }, null, 2) + "\n");
      made = true;
    }
    const opened = await runInBlender<{ loaded: string }>(scripts.open(ifc), 180_000);
    res.json({ file: path.basename(ifc), made, opened: !!opened.loaded });
  }),
);

/** The changes in the working copy as input values (after saving it in Bonsai if it is open there). */
bonsai.post(
  "/projects/:id/bonsai/sync",
  wrap(async (req, res) => {
    const id = projectId(req);
    const { ifc, base, meta } = files(id);
    const m = await readMeta(meta);
    if (!m || !existsSync(ifc)) throw new LabError(404, "no copy to bring back: use Edit in Bonsai first");
    let saved = false;
    if (await reachable()) saved = (await runInBlender<{ saved: boolean }>(scripts.saveIfOpen(ifc))).saved;
    const r = parseLab<{ values: Record<string, number | string>; changes: unknown[] }>(
      await runLab(["sync", id, "--file", path.basename(ifc), "--values", JSON.stringify(m.values),
        ...(existsSync(base) ? ["--base", path.basename(base)] : [])], { timeoutMs: 180_000 }));
    // always measured from the inputs the copy was built from: the copy holds only what was moved in Bonsai, not
    // what follows from it (the brackets under a raised shelf), so each bring-back gives the whole result so far
    await writeFile(meta, JSON.stringify({ ...m, synced: new Date().toISOString() }, null, 2) + "\n");
    res.json({ ...r, saved });
  }),
);
