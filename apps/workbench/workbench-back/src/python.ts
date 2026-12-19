import { spawn } from "node:child_process";
import { ROOT } from "./config.js";

export interface LabResult {
  code: number;
  stdout: string;
  stderr: string;
  ms: number;
}

/** Runs `uv run python -m lab.workbench <args>` in the repo root. The Python prints JSON on stdout. */
export function runLab(args: string[], timeoutMs = 120_000): Promise<LabResult> {
  const t0 = Date.now();
  return new Promise((resolve, reject) => {
    const child = spawn("uv", ["run", "--project", ROOT, "python", "-m", "lab.workbench", ...args], {
      cwd: ROOT,
      env: process.env,
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? -1, stdout, stderr, ms: Date.now() - t0 });
    });
  });
}

export class LabError extends Error {
  constructor(
    public status: number,
    message: string,
    public detail?: string,
  ) {
    super(message);
  }
}

/** Parses the JSON answer; exit 2 is a refused input (422), anything else not 0 is a failure (500). */
export function parseLab<T>(r: LabResult): T {
  if (r.code === 2) {
    let msg = "input refused";
    try {
      msg = JSON.parse(r.stdout).error ?? msg;
    } catch {
      /* keep the default */
    }
    throw new LabError(422, msg);
  }
  if (r.code !== 0) {
    const tail = r.stderr.trim().split("\n").slice(-12).join("\n");
    throw new LabError(500, "the Python build failed", tail);
  }
  return JSON.parse(r.stdout) as T;
}
