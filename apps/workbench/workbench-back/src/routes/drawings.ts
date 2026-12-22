import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { Router } from "express";
import { CACHE, LAB_SRC, PROJECTS } from "../config.js";
import { LabError, parseLab, runLab } from "../python.js";
import { IFC_FILE, projectId, wrap } from "./common.js";

/** Plans, sections and an elevation cut from a project's own model (`lab.workbench.cut`), for projects that
 * open as models. Cached on disk by the model file and the cutter's code: a model is cut once. */
export const drawings = Router();

const running = new Map<string, Promise<unknown>>();

drawings.get(
  "/projects/:id/drawings/:file",
  wrap(async (req, res) => {
    const id = projectId(req);
    const file = String(req.params.file);
    if (!IFC_FILE.test(file)) throw new LabError(400, "bad file name");
    const model = path.join(PROJECTS, id, "models", file);
    if (!existsSync(model)) throw new LabError(404, "no such model");
    const m = await stat(model);
    const code = Math.max(...(await Promise.all(["cut.py", "__main__.py"].map(async (f) => (await stat(path.join(LAB_SRC, "workbench", f))).mtimeMs))));
    const key = createHash("sha256").update(`${file}|${m.size}|${m.mtimeMs}|${code}`).digest("hex").slice(0, 16);
    const out = path.join(CACHE, id, "drawings", `${key}.json`);
    if (!existsSync(out)) {
      let job = running.get(out);
      if (!job) {
        job = (async () => {
          const r = parseLab<{ drawings: unknown[] }>(await runLab(["drawings", id, "--file", file], { timeoutMs: 300_000 }));
          await mkdir(path.dirname(out), { recursive: true });
          await writeFile(out, JSON.stringify(r));
        })().finally(() => running.delete(out));
        running.set(out, job);
      }
      await job;
    }
    res.type("application/json").send(await readFile(out));
  }),
);
