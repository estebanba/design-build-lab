import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { Router } from "express";
import { runInBlender, scripts } from "../blender.js";
import { modelsDir } from "../config.js";
import { LabError } from "../python.js";
import { IFC_FILE, projectId, wrap } from "./common.js";

/** Drawings of a model project: the SVGs Bonsai makes from the drawings set up in the model (plans, sections,
 * elevations, with its own linework, hatching and annotations), in `drawings/` next to the IFC. The app only
 * shows them: each element's `ifc:guid` is copied to `data-id`, so selection and hover link as elsewhere.
 * "Make drawings" asks Bonsai to (re)make them, when the model is the file open there. */
export const drawings = Router();

/** The drawings a model has set up: the SVG paths its document references name (`drawings/<name>.svg`), read
 * from the IFC's text, so models sharing a folder each show their own. */
async function referenced(model: string): Promise<string[]> {
  const text = await readFile(model, "latin1");
  const names = new Set<string>();
  for (const m of text.matchAll(/'(?:[^']*\/)?drawings\/([^'/]+\.svg)'/gi)) names.add(m[1]);
  // plans first, then sections and elevations, each in the order the model lists them (storeys bottom up)
  const rank = (n: string) => (/plan/i.test(n) ? 0 : /section/i.test(n) ? 1 : /elevation/i.test(n) ? 2 : 3);
  return [...names].sort((a, b) => rank(a) - rank(b));
}

drawings.get(
  "/projects/:id/drawings/:file",
  wrap(async (req, res) => {
    const id = projectId(req);
    const file = String(req.params.file);
    if (!IFC_FILE.test(file)) throw new LabError(400, "bad file name");
    const model = path.join(modelsDir(id), file);
    if (!existsSync(model)) throw new LabError(404, "no such model");
    const dir = path.join(modelsDir(id), "drawings");
    const svgs = (await referenced(model)).filter((f) => existsSync(path.join(dir, f)));
    const out = await Promise.all(svgs.map(async (f) => {
      const svg = (await readFile(path.join(dir, f), "utf8")).replace(/ ifc:guid="([^"]+)"/g, ' ifc:guid="$1" data-id="$1"');
      return { id: f.replace(/\.svg$/i, ""), title: f.replace(/\.svg$/i, ""), svg };
    }));
    res.json({ drawings: out });
  }),
);

/** Bonsai (re)makes every drawing of the model, if it is the IFC open there; a model without drawings first
 * gets a standard set, saved into the IFC. */
drawings.post(
  "/projects/:id/drawings/:file/make",
  wrap(async (req, res) => {
    const id = projectId(req);
    const file = String(req.params.file);
    if (!IFC_FILE.test(file)) throw new LabError(400, "bad file name");
    const model = path.join(modelsDir(id), file);
    if (!existsSync(model)) throw new LabError(404, "no such model");
    const r = await runInBlender<{ made: string[]; failed: string[]; added: string[]; open: string | null }>(scripts.makeDrawings(model), 300_000);
    if (r.open !== model) throw new LabError(409, `Bonsai has ${r.open ? path.basename(r.open) : "no model"} open: open ${file} in Bonsai first (Model, Open in Bonsai)`);
    res.json(r);
  }),
);
