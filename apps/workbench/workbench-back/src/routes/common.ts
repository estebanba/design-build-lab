import type { NextFunction, Request, Response } from "express";
import { LabError } from "../python.js";

/** Shared by the route modules: the id checks and the async wrapper. */
export const PROJECT_ID = /^[a-z0-9][a-z0-9_-]*$/;
export const IFC_FILE = /^[\w.-]+\.ifc$/;
export const BUILD_ID = /^[0-9a-f]{16}$/;

export type Handler = (req: Request, res: Response) => Promise<void>;
export const wrap = (h: Handler) => (req: Request, res: Response, next: NextFunction) => h(req, res).catch(next);

export function projectId(req: Request): string {
  const id = String(req.params.id);
  if (!PROJECT_ID.test(id)) throw new LabError(400, "bad project id");
  return id;
}
