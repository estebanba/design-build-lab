import { existsSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));

/** The lab repo root: apps/workbench/workbench-back/src -> four levels up. */
export const ROOT = path.resolve(here, "../../../..");
/** The projects folder; tests point it at a temporary folder (WORKBENCH_PROJECTS) so they never touch the real ones. */
export const PROJECTS = process.env.WORKBENCH_PROJECTS ?? path.join(ROOT, "projects");
export const LAB_SRC = path.join(ROOT, "src", "lab");
/** Builds made from the app: never the project's own shop/ or models/ (git-ignored). */
export const CACHE = path.resolve(here, "../.cache");
export const PORT = Number(process.env.WORKBENCH_PORT ?? 4200);
export const HOST = "127.0.0.1";
/** Builds kept per project; older ones are removed. */
export const KEEP_BUILDS = 40;

/** Model folders outside the repo the app may open: the git-ignored list in local/workbench-external.json
 * (`{"<id>": {"title", "subtitle", "models": "<folder>"}}`, as `lab.workbench` reads it). Nothing outside
 * the repo is served unless it is listed there. */
export const EXTERNAL = process.env.WORKBENCH_EXTERNAL ?? path.join(ROOT, "local", "workbench-external.json");
let external: { mtime: number; dirs: Record<string, string> } = { mtime: -1, dirs: {} };

function externalDirs(): Record<string, string> {
  if (!existsSync(EXTERNAL)) return {};
  const mtime = statSync(EXTERNAL).mtimeMs;
  if (mtime !== external.mtime) {
    const dirs: Record<string, string> = {};
    try {
      const list = JSON.parse(readFileSync(EXTERNAL, "utf8")) as Record<string, { models?: string }>;
      for (const [id, v] of Object.entries(list)) {
        const dir = path.resolve((v.models ?? "").replace(/^~(?=\/|$)/, homedir()));
        if (/^[a-z0-9][a-z0-9-]{0,59}$/.test(id) && existsSync(dir) && !existsSync(path.join(PROJECTS, id))) dirs[id] = dir;
      }
    } catch {
      /* an unreadable list opens nothing */
    }
    external = { mtime, dirs };
  }
  return external.dirs;
}

/** Where a project's models are: projects/<id>/models, or its allow-listed outside folder. */
export function modelsDir(id: string): string {
  return externalDirs()[id] ?? path.join(PROJECTS, id, "models");
}
