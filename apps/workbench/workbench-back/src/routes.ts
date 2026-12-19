import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { CACHE, KEEP_BUILDS, LAB_SRC, PROJECTS } from "./config.js";
import { LabError, parseLab, runLab } from "./python.js";

export const api = Router();

const PROJECT_ID = /^[a-z0-9][a-z0-9_-]*$/;
const IFC_FILE = /^[\w.-]+\.ifc$/;
const BUILD_ID = /^[0-9a-f]{16}$/;

type Handler = (req: Request, res: Response) => Promise<void>;
const wrap = (h: Handler) => (req: Request, res: Response, next: NextFunction) => h(req, res).catch(next);

function projectId(req: Request): string {
  const id = String(req.params.id);
  if (!PROJECT_ID.test(id)) throw new LabError(400, "bad project id");
  return id;
}

api.get("/health", (_req, res) => {
  res.json({ ok: true, service: "workbench-back" });
});

api.get(
  "/projects",
  wrap(async (_req, res) => {
    res.json(parseLab(await runLab(["list"])));
  }),
);

api.get(
  "/projects/:id",
  wrap(async (req, res) => {
    res.json(parseLab(await runLab(["describe", projectId(req)])));
  }),
);

const BuildBody = z.object({
  values: z.record(z.string().regex(/^[a-z][a-z0-9_]*$/), z.union([z.number().finite(), z.string().max(40)])),
});

/** The newest change to the project's build.py or the lab's Python: part of the cache key, so editing the
 * code never serves an old build. */
async function codeStamp(id: string): Promise<number> {
  let newest = (await stat(path.join(PROJECTS, id, "build.py"))).mtimeMs;
  const walk = async (dir: string): Promise<void> => {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (e.name !== "__pycache__") await walk(p);
      } else if (e.name.endsWith(".py")) newest = Math.max(newest, (await stat(p)).mtimeMs);
    }
  };
  await walk(LAB_SRC);
  return newest;
}

/** Same project, values and code: the same build (cached on disk); parallel requests share one run. */
const running = new Map<string, Promise<unknown>>();

api.post(
  "/projects/:id/build",
  wrap(async (req, res) => {
    const id = projectId(req);
    const parsed = BuildBody.safeParse(req.body);
    if (!parsed.success) throw new LabError(400, "bad input", parsed.error.message);
    const values = Object.fromEntries(Object.entries(parsed.data.values).sort(([a], [b]) => a.localeCompare(b)));
    const json = JSON.stringify(values);
    const stamp = await codeStamp(id).catch(() => {
      throw new LabError(404, `no project ${id} with a build.py`);
    });
    const build = createHash("sha256").update(`${id}\n${stamp}\n${json}`).digest("hex").slice(0, 16);
    const dir = path.join(CACHE, id, build);
    const cached = path.join(dir, "result.json");

    let result: unknown;
    if (existsSync(cached)) {
      result = JSON.parse(await readFile(cached, "utf8"));
    } else {
      const key = `${id}/${build}`;
      let job = running.get(key);
      if (!job) {
        job = (async () => {
          await mkdir(dir, { recursive: true });
          try {
            const r = parseLab<Record<string, unknown>>(await runLab(["build", id, "--values", json, "--out", dir]));
            await writeFile(cached, JSON.stringify(r));
            prune(path.join(CACHE, id)).catch(() => undefined);
            return r;
          } catch (e) {
            await rm(dir, { recursive: true, force: true });
            throw e;
          }
        })().finally(() => running.delete(key));
        running.set(key, job);
      }
      result = await job;
    }
    const r = result as { model: string };
    res.json({ ...r, build, modelUrl: `/api/builds/${id}/${build}/${r.model}` });
  }),
);

async function prune(projectCache: string) {
  const dirs = await readdir(projectCache);
  if (dirs.length <= KEEP_BUILDS) return;
  const withTime = await Promise.all(
    dirs.map(async (d) => ({ d, t: (await stat(path.join(projectCache, d))).mtimeMs })),
  );
  withTime.sort((a, b) => b.t - a.t);
  for (const { d } of withTime.slice(KEEP_BUILDS)) await rm(path.join(projectCache, d), { recursive: true, force: true });
}

/** A project's own model, as built by its script (viewer-only projects use these). */
api.get("/projects/:id/models/:file", (req, res, next) => {
  try {
    const id = projectId(req);
    const file = String(req.params.file);
    if (!IFC_FILE.test(file)) throw new LabError(400, "bad file name");
    res.sendFile(path.join(PROJECTS, id, "models", file), { dotfiles: "allow", headers: { "Content-Type": "application/x-step" } }, (e) => {
      if (e) next(new LabError(404, "no such model"));
    });
  } catch (e) {
    next(e);
  }
});

/** A model built from the app. */
api.get("/builds/:id/:build/:file", (req, res, next) => {
  try {
    const id = projectId(req);
    const build = String(req.params.build);
    const file = String(req.params.file);
    if (!BUILD_ID.test(build) || !IFC_FILE.test(file)) throw new LabError(400, "bad build");
    res.sendFile(path.join(CACHE, id, build, file), { dotfiles: "allow", headers: { "Content-Type": "application/x-step" } }, (e) => {
      if (e) next(new LabError(404, "no such build"));
    });
  } catch (e) {
    next(e);
  }
});
