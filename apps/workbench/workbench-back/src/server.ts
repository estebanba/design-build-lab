import express, { type NextFunction, type Request, type Response } from "express";
import { HOST, PORT, ROOT } from "./config.js";
import { LabError } from "./python.js";
import { build } from "./routes/build.js";
import { docs } from "./routes/docs.js";
import { files } from "./routes/files.js";
import { integrations } from "./routes/integrations.js";
import { projects } from "./routes/projects.js";
import { variants } from "./routes/variants.js";
import { drawings } from "./routes/drawings.js";
import { bonsai } from "./routes/bonsai.js";
import { analysis } from "./routes/analysis.js";

const app = express();
app.disable("x-powered-by");
// only this machine's names: a web page that rebinds its own domain to 127.0.0.1 (DNS rebinding) still sends
// its own Host, and is refused (review L22). The dev server forwards the browser's Host (port 5430).
const HOSTS = new Set(["127.0.0.1", "localhost"].flatMap((h) => [`${h}:${PORT}`, `${h}:5430`]));
app.use((req, res, next) => {
  if (HOSTS.has(String(req.headers.host))) return next();
  res.status(403).json({ error: "this server answers localhost only" });
});
app.use(express.json({ limit: "100kb" }));
for (const r of [projects, build, files, drawings, analysis, bonsai, variants, integrations, docs]) app.use("/api", r);
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "no such endpoint" });
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof LabError) {
    if (err.status >= 500) console.error(err.message, err.detail ?? "");
    res.status(err.status).json({ error: err.message, detail: err.detail });
    return;
  }
  console.error(err);
  res.status(500).json({ error: "server error" });
});

app.listen(PORT, HOST, () => {
  console.log(`workbench-back on http://${HOST}:${PORT}/api (lab: ${ROOT})`);
});
