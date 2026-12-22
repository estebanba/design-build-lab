import { Router } from "express";
import { parseLab, runLab } from "../python.js";
import { projectId, wrap } from "./common.js";

/** The lab's projects, as the Python sees them: the list, and one project's description (its inputs). */
export const projects = Router();

projects.get("/health", (_req, res) => {
  res.json({ ok: true, service: "workbench-back" });
});

projects.get(
  "/projects",
  wrap(async (_req, res) => {
    res.json(parseLab(await runLab(["list"])));
  }),
);

projects.get(
  "/projects/:id",
  wrap(async (req, res) => {
    res.json(parseLab(await runLab(["describe", projectId(req)])));
  }),
);

