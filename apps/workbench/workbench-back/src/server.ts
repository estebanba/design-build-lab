import express, { type NextFunction, type Request, type Response } from "express";
import { HOST, PORT, ROOT } from "./config.js";
import { LabError } from "./python.js";
import { api } from "./routes.js";
import { variants } from "./variants.js";

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "100kb" }));
app.use("/api", api);
app.use("/api", variants);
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
