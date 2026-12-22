import { existsSync } from "node:fs";
import path from "node:path";
import { Router } from "express";
import { z } from "zod";
import { BLENDER_PORT, SERVER, reachable, reachablePort, runInBlender, scripts } from "../blender.js";
import { CACHE, PROJECTS } from "../config.js";
import { LabError } from "../python.js";
import { BUILD_ID, IFC_FILE, PROJECT_ID, wrap } from "./common.js";

/** Blender and Bonsai (through the lab's pinned MCP client, src/blender.ts) and CADCraft's status. */
export const integrations = Router();

const GUID = /^[0-9A-Za-z_$]{22}$/;

integrations.get(
  "/blender/status",
  wrap(async (_req, res) => {
    res.json({ reachable: await reachable(), port: BLENDER_PORT, server: SERVER });
  }),
);

integrations.get(
  "/cadcraft/status",
  wrap(async (_req, res) => {
    res.json({ reachable: await reachablePort(7979), port: 7979, server: "cadcraft-cli mcp --connect 127.0.0.1:7979" });
  }),
);

integrations.get(
  "/blender/info",
  wrap(async (_req, res) => {
    res.json(await runInBlender(scripts.info()));
  }),
);

const OpenBody = z.object({
  project: z.string().regex(PROJECT_ID),
  build: z.string().regex(BUILD_ID).optional(),
  file: z.string().regex(IFC_FILE),
});

/** Opens the model the app shows in Bonsai: a project's own IFC, or a build made from the app. */
integrations.post(
  "/blender/open",
  wrap(async (req, res) => {
    const b = OpenBody.safeParse(req.body);
    if (!b.success) throw new LabError(400, "bad model", b.error.message);
    const { project, build, file } = b.data;
    const full = build ? path.join(CACHE, project, build, file) : path.join(PROJECTS, project, "models", file);
    if (!existsSync(full)) throw new LabError(404, "no such model");
    res.json(await runInBlender(scripts.open(full), 180_000));
  }),
);

integrations.get(
  "/blender/selection",
  wrap(async (_req, res) => {
    res.json(await runInBlender(scripts.selection()));
  }),
);

integrations.post(
  "/blender/select",
  wrap(async (req, res) => {
    const b = z.object({ guids: z.array(z.string().regex(GUID)).max(2000) }).safeParse(req.body);
    if (!b.success) throw new LabError(400, "bad selection", b.error.message);
    res.json(await runInBlender(scripts.select(b.data.guids)));
  }),
);

