import path from "node:path";
import { Router } from "express";
import { CACHE, modelsDir, PROJECTS } from "../config.js";
import { LabError } from "../python.js";
import { BUILD_ID, IFC_FILE, projectId } from "./common.js";

/** Files served to the app: a project's own models, its pictures and drawing exports, and models built here. */
export const files = Router();

/** A project's own model, as built by its script (viewer-only projects use these). */
files.get("/projects/:id/models/:file", (req, res, next) => {
  try {
    const id = projectId(req);
    const file = String(req.params.file);
    if (!IFC_FILE.test(file)) throw new LabError(400, "bad file name");
    res.sendFile(path.join(modelsDir(id), file), { dotfiles: "allow", headers: { "Content-Type": "application/x-step" } }, (e) => {
      if (e) next(new LabError(404, "no such model"));
    });
  } catch (e) {
    next(e);
  }
});

const IMAGE_FILE = /^[\w. -]+\.(png|jpe?g|webp|svg|pdf)$/i;
const IMAGE_TYPE: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", svg: "image/svg+xml", pdf: "application/pdf",
};

/** A project's picture or drawing export (images/ or drawings/; git-ignored there, served locally only). */
files.get("/projects/:id/files/:folder/:file", (req, res, next) => {
  try {
    const id = projectId(req);
    const folder = String(req.params.folder);
    const file = String(req.params.file);
    if (!["images", "drawings"].includes(folder) || !IMAGE_FILE.test(file)) throw new LabError(400, "bad file");
    const ext = file.split(".").pop()!.toLowerCase();
    res.sendFile(path.join(PROJECTS, id, folder, file), { headers: { "Content-Type": IMAGE_TYPE[ext] } }, (e) => {
      if (e) next(new LabError(404, "no such file"));
    });
  } catch (e) {
    next(e);
  }
});

/** A model built from the app. */
files.get("/builds/:id/:build/:file", (req, res, next) => {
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

