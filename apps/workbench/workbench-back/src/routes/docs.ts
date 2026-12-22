import { readFile } from "node:fs/promises";
import path from "node:path";
import { Router } from "express";
import { ROOT } from "../config.js";
import { LabError } from "../python.js";
import { wrap } from "./common.js";

/** Lab docs shown in the app (read only). */
export const docs = Router();

const DOCS: Record<string, string> = {
  setup: "docs/02_SETUP.md",
  decisions: "docs/01_DECISIONS.md",
  workbench: "apps/workbench/SPEC.md",
};

docs.get(
  "/docs/:name",
  wrap(async (req, res) => {
    const file = DOCS[String(req.params.name)];
    if (!file) throw new LabError(404, "no such doc");
    res.type("text/markdown").send(await readFile(path.join(ROOT, file), "utf8"));
  }),
);
