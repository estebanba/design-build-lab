import { spawn } from "node:child_process";
import { createConnection } from "node:net";
import { ROOT } from "./config.js";
import { LabError } from "./python.js";

/** The bridge to Blender and Bonsai. Everything goes through the lab's pinned MCP server
 * (`uv run python -m lab.blender_mcp`, mcp-for-blender 2.2.7, telemetry off, localhost only: decisions C1 to C4),
 * which talks to the MCP for Blender add-on on localhost:9876. The app only sends the fixed scripts below,
 * with its values as JSON literals; it never forwards code from a request. */

export const BLENDER_PORT = 9876;
export const SERVER = "mcp-for-blender 2.2.7";

/** Is the add-on's server listening? A TCP connect and close: nothing is sent. */
export function reachable(timeoutMs = 700): Promise<boolean> {
  return reachablePort(BLENDER_PORT, timeoutMs);
}

/** Is something listening on this local port? Connect and close, nothing sent. */
export function reachablePort(port: number, timeoutMs = 700): Promise<boolean> {
  return new Promise((resolve) => {
    const s = createConnection({ host: "127.0.0.1", port });
    const done = (ok: boolean) => {
      s.destroy();
      resolve(ok);
    };
    s.setTimeout(timeoutMs, () => done(false));
    s.once("connect", () => done(true));
    s.once("error", () => done(false));
  });
}

/** Runs one of the scripts in Blender and returns the JSON it printed after WB_JSON=. */
export async function runInBlender<T>(code: string, timeoutMs = 60_000): Promise<T> {
  if (!(await reachable())) throw new LabError(503, "Blender is not reachable: open Blender and press Start MCP Server (N panel, MCP tab)");
  const calls = JSON.stringify([["execute_blender_code", { code, user_prompt: "workbench app" }]]);
  const out = await new Promise<string>((resolve, reject) => {
    const child = spawn("uv", ["run", "--project", ROOT, "python", "-m", "lab.blender_mcp", calls], { cwd: ROOT, env: process.env });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
    child.on("error", reject);
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0 && !stdout) reject(new LabError(502, "the MCP bridge failed", stderr.slice(-800)));
      else resolve(stdout);
    });
  });
  const m = out.match(/WB_JSON=(\{.*\})/);
  if (!m) throw new LabError(502, "Blender answered without a result", out.slice(-800));
  return JSON.parse(m[1]) as T;
}

const lit = (v: unknown) => JSON.stringify(v); // a JSON literal is also a valid Python literal for these values

export const scripts = {
  info: () => `
import bpy, json, addon_utils
version, path = None, None
for m in addon_utils.modules():
    if m.__name__.split(".")[-1] == "bonsai":
        v = addon_utils.module_bl_info(m).get("version")
        version = ".".join(str(x) for x in v) if isinstance(v, (tuple, list)) else (str(v) if v else "installed")
try:
    import bonsai.tool as tool
    path = tool.Ifc.get_path() if tool.Ifc.get() else None
except Exception:
    pass
print("WB_JSON=" + json.dumps({"blender": bpy.app.version_string, "bonsai": version, "file": path}))
`,
  open: (path: string) => `
import bpy, json
bpy.ops.bim.load_project(filepath=${lit(path)}, should_start_fresh_session=True)
print("WB_JSON=" + json.dumps({"loaded": ${lit(path)}}))
`,
  /** Bonsai makes every drawing of the model, only if this file is the one open. A model with no drawings first
   * gets a standard set (plans per storey, two sections; `src/lab/blender/drawings.py`), saved into the IFC. */
  makeDrawings: (path: string) => `
import bpy, json
out = {"made": [], "failed": [], "added": [], "open": None}
try:
    import bonsai.tool as tool
    out["open"] = tool.Ifc.get_path() if tool.Ifc.get() else None
    if out["open"] == ${lit(path)}:
        ns = {}
        exec(open(${lit(`${ROOT}/src/lab/blender/drawings.py`)}).read(), ns)
        out["added"] = ns["setup"]().get("added", [])
        if out["added"]:
            bpy.ops.bim.save_project()
        out.update(ns["make"]())
except Exception as e:
    out["failed"].append(str(e)[:200])
print("WB_JSON=" + json.dumps(out))
`,
  /** Saves the IFC open in Bonsai, only if it is this file (the app's working copy). */
  saveIfOpen: (path: string) => `
import bpy, json
saved = False
try:
    import bonsai.tool as tool
    if tool.Ifc.get() and tool.Ifc.get_path() == ${lit(path)}:
        bpy.ops.bim.save_project()
        saved = True
except Exception:
    pass
print("WB_JSON=" + json.dumps({"saved": saved}))
`,
  selection: () => `
import bpy, json
import bonsai.tool as tool
ids = []
for o in bpy.context.selected_objects:
    e = tool.Ifc.get_entity(o)
    if e is not None and hasattr(e, "GlobalId"):
        ids.append(e.GlobalId)
print("WB_JSON=" + json.dumps({"guids": ids, "file": tool.Ifc.get_path() if tool.Ifc.get() else None}))
`,
  select: (guids: string[]) => `
import bpy, json
import bonsai.tool as tool
f = tool.Ifc.get()
n, last = 0, None
if f is not None:
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for g in ${lit(guids)}:
        try:
            e = f.by_guid(g)
        except Exception:
            continue
        o = tool.Ifc.get_object(e)
        if o is not None:
            o.select_set(True)
            n, last = n + 1, o
    if last is not None:
        bpy.context.view_layer.objects.active = last
print("WB_JSON=" + json.dumps({"selected": n, "asked": ${guids.length}}))
`,
};
