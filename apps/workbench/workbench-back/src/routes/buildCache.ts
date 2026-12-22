import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, stat, utimes, writeFile } from "node:fs/promises";
import path from "node:path";
import { CACHE, KEEP_BUILDS, LAB_SRC, PROJECTS } from "../config.js";
import { LabError, parseLab, runLab } from "../python.js";

/** The newest change to the project's build.py or the lab's Python: part of the cache key, so editing the
 * code never serves an old build. */
async function codeStamp(id: string): Promise<number> {
  let newest = (await stat(path.join(PROJECTS, id, "build.py"))).mtimeMs;
  const walk = async (dir: string): Promise<void> => {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (e.name !== "__pycache__") await walk(p);
      } else if (e.name.endsWith(".py")) newest = Math.max(newest, (await stat(p)).mtimeMs);
    }
  };
  await walk(LAB_SRC);
  return newest;
}

/** Same project, values and code: the same build (cached on disk); parallel requests share one run. */
const running = new Map<string, { job: Promise<Record<string, unknown>>; ctl: AbortController; waiters: number }>();

/** A build of these values: from the disk cache when the same project, values and code were built before,
 * else run once (parallel requests for the same build share the run). Returns the result and the build id. */
/** At most this many Python builds at once; the others wait their turn (each is a process of its own). */
const MAX_BUILDS = 2;
let active = 0;
const waiting: (() => void)[] = [];
async function slot(signal: AbortSignal): Promise<() => void> {
  if (active >= MAX_BUILDS) {
    await new Promise<void>((go, stop) => {
      const turn = () => {
        signal.removeEventListener("abort", leave);
        go();
      };
      const leave = () => {
        waiting.splice(waiting.indexOf(turn), 1);
        stop(new LabError(499, "build cancelled"));
      };
      waiting.push(turn);
      signal.addEventListener("abort", leave, { once: true });
    });
  }
  active++;
  return () => {
    active--;
    waiting.shift()?.();
  };
}

/** A build of these values: from the disk cache when the same project, values and code were built before,
 * else run once. Parallel requests for the same build share the run; it is cancelled (the Python killed) only
 * when every request waiting for it has gone (the app aborts a build a newer keystroke replaced). */
export async function buildOnce(id: string, values: Record<string, number | string>, signal?: AbortSignal): Promise<{ result: Record<string, unknown>; build: string }> {
  const sorted = Object.fromEntries(Object.entries(values).sort(([a], [b]) => a.localeCompare(b)));
  const json = JSON.stringify(sorted);
  const stamp = await codeStamp(id).catch(() => {
    throw new LabError(404, `no project ${id} with a build.py`);
  });
  const build = createHash("sha256").update(`${id}\n${stamp}\n${json}`).digest("hex").slice(0, 16);
  const dir = path.join(CACHE, id, build);
  const cached = path.join(dir, "result.json");
  if (existsSync(cached)) {
    // a hit counts as use: pruning keeps the newest, so a build a client is about to fetch isn't deleted
    const now = new Date();
    await utimes(dir, now, now).catch(() => undefined);
    return { result: JSON.parse(await readFile(cached, "utf8")), build };
  }
  const key = `${id}/${build}`;
  let run = running.get(key);
  if (!run) {
    const ctl = new AbortController();
    const job = (async () => {
      const done = await slot(ctl.signal);
      try {
        await mkdir(dir, { recursive: true });
        const r = parseLab<Record<string, unknown>>(await runLab(["build", id, "--values", json, "--out", dir], { signal: ctl.signal }));
        await writeFile(cached, JSON.stringify(r));
        prune(path.join(CACHE, id)).catch(() => undefined);
        return r;
      } catch (e) {
        await rm(dir, { recursive: true, force: true });
        throw e;
      } finally {
        done();
      }
    })().finally(() => running.delete(key));
    job.catch(() => undefined); // a cancelled run nobody waits for is not an unhandled rejection
    run = { job, ctl, waiters: 0 };
    running.set(key, run);
  }
  const r = run;
  r.waiters++;
  const leave = () => {
    if (--r.waiters === 0) r.ctl.abort();
  };
  signal?.addEventListener("abort", leave, { once: true });
  try {
    return { result: await r.job, build };
  } finally {
    signal?.removeEventListener("abort", leave);
    if (!signal?.aborted) r.waiters--;
  }
}

async function prune(projectCache: string) {
  const dirs = await readdir(projectCache);
  if (dirs.length <= KEEP_BUILDS) return;
  const withTime = await Promise.all(
    dirs.map(async (d) => ({ d, t: (await stat(path.join(projectCache, d))).mtimeMs })),
  );
  withTime.sort((a, b) => b.t - a.t);
  for (const { d } of withTime.slice(KEEP_BUILDS)) await rm(path.join(projectCache, d), { recursive: true, force: true });
}

