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
