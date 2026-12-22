import { Router } from "express";
import { z } from "zod";
import { LabError } from "../python.js";
import { buildOnce } from "./buildCache.js";
import { projectId, wrap } from "./common.js";

/** Builds a parametric project with the given values (see buildCache.ts). */
export const build = Router();

const BuildBody = z.object({
  values: z.record(z.string().regex(/^[a-z][a-z0-9_]*$/), z.union([z.number().finite(), z.string().max(40)])),
});

build.post(
  "/projects/:id/build",
  wrap(async (req, res) => {
    const id = projectId(req);
    const parsed = BuildBody.safeParse(req.body);
    if (!parsed.success) throw new LabError(400, "bad input", parsed.error.message);
    // the app closes the request when a newer keystroke replaces this build: stop waiting, and let the cache
    // kill the Python if no one else waits for the same build
    const gone = new AbortController();
    res.on("close", () => {
      if (!res.writableFinished) gone.abort();
    });
    const { result, build: key } = await buildOnce(id, parsed.data.values, gone.signal);
    if (gone.signal.aborted) return;
    const r = result as { model: string };
    res.json({ ...r, build: key, modelUrl: `/api/builds/${id}/${key}/${r.model}` });
  }),
);
