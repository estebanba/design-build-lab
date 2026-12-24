import { existsSync } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Router } from "express";
import { modelsDir } from "../config.js";
import { LabError, parseLab, runLab } from "../python.js";
import { IFC_FILE, projectId, wrap } from "./common.js";

/** A model project's analysis: tables, checks and a summary read from one of its models by the project's
 * `analyse.py` (or the script its allow-list entry names). The design is made elsewhere (in Bonsai, say); this
 * only reads it. Kept per model file and version, in memory. */
export const analysis = Router();

const cache = new Map<string, Promise<unknown>>();

analysis.get(
  "/projects/:id/analysis/:file",
  wrap(async (req, res) => {
    const id = projectId(req);
    const file = String(req.params.file);
    if (!IFC_FILE.test(file)) throw new LabError(400, "bad file name");
    const model = path.join(modelsDir(id), file);
    if (!existsSync(model)) throw new LabError(404, "no such model");
    const m = await stat(model);
    const key = `${id}/${file}/${m.size}/${m.mtimeMs}`;
    let job = cache.get(key);
    if (!job) {
      job = runLab(["analyse", id, "--file", file], { timeoutMs: 120_000 }).then((r) => parseLab(r));
      cache.set(key, job);
      job.catch(() => cache.delete(key));
    }
    res.json(await job);
  }),
);
