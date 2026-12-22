import { spawn } from "node:child_process";
import { ROOT } from "./config.js";

export interface LabResult {
  code: number;
  stdout: string;
  stderr: string;
  ms: number;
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

/** Runs `uv run python -m lab.workbench <args>` in the repo root. The Python prints JSON on stdout. An aborted
 * signal ends the run: uv and its Python are one process group, killed together (uv alone would leave Python
 * building). */
export function runLab(args: string[], opts: { timeoutMs?: number; signal?: AbortSignal } = {}): Promise<LabResult> {
  const { timeoutMs = 120_000, signal } = opts;
  const t0 = Date.now();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new LabError(499, "build cancelled"));
    const child = spawn("uv", ["run", "--project", ROOT, "python", "-m", "lab.workbench", ...args], {
      cwd: ROOT,
      env: process.env,
      detached: true, // its own process group, so a kill reaches Python too
    });
    const kill = (sig: NodeJS.Signals) => {
      try {
        if (child.pid) process.kill(-child.pid, sig);
      } catch {
        /* already gone */
      }
    };
    let cancelled = false;
    const onAbort = () => {
      cancelled = true;
      kill("SIGTERM");
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    const timer = setTimeout(() => kill("SIGKILL"), timeoutMs);
    child.on("error", (e) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      reject(e);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      if (cancelled) return reject(new LabError(499, "build cancelled"));
      resolve({ code: code ?? -1, stdout, stderr, ms: Date.now() - t0 });
    });
  });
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
