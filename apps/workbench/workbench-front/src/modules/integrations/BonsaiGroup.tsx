import { useState } from "react";
import { api, ApiError } from "../../core/api";
import { useBuild } from "../build/state";
import { useBlender } from "./blender";
import { useModel } from "../model/state";
import { useProject } from "../project/state";
import { BlenderIcon, ReceiveIcon, SendIcon } from "../../ui/icons";

/** Toolbar group: hand the current model to Bonsai, and move the selection both ways (by GlobalId). */
export function BonsaiGroup() {
  const { project } = useProject();
  const { result } = useBuild();
  const { modelFile, selection, select } = useModel();
  const blender = useBlender();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  if (!project) return null;
  const up = !!blender?.reachable;
  const why = up ? undefined : "Blender is closed, or its MCP server is not started (Blender: N panel, MCP tab, Start MCP Server)";
  const say = (text: string, bad = false) => {
    setMsg({ text, bad });
    window.setTimeout(() => setMsg(null), 7000);
  };
  const run = async (name: string, f: () => Promise<string>) => {
    setBusy(name);
    try {
      say(await f());
    } catch (e) {
      const m = e instanceof ApiError ? e.message : "failed";
      say(`${m}. Is Blender open with its MCP server started? See Tools, Blender and Bonsai.`, true);
    } finally {
      setBusy(null);
    }
  };
  const model = project.parametric
    ? result && { project: project.id, build: result.build, file: result.model }
    : modelFile && { project: project.id, file: modelFile };
  return (
    <div className="tool-group bonsai-group">
      <span className={`dot ${up ? "ok" : ""}`} title={up ? "Blender connected (localhost:9876)" : why} aria-hidden />
      <span className="sr-only">{up ? "Blender connected" : "Blender not connected"}</span>
      <button className="text-button with-icon" disabled={!up || !model || !!busy} title={why ?? "Open this model in Bonsai (it replaces what Bonsai has open)"}
        onClick={() => model && run("open", async () => {
          // Bonsai has a file open: ask before replacing it (unsaved edits there would be lost)
          const now = await api.blenderInfo().catch(() => null);
          if (now?.file && !window.confirm(`Bonsai has ${now.file.split("/").pop()} open. Replace it with this model? Unsaved changes in Bonsai are lost.`)) return "Kept what Bonsai has open";
          return `Opened in Bonsai: ${(await api.blenderOpen(model)).loaded.split("/").pop()}`;
        })}>
        <BlenderIcon /> {busy === "open" ? "Opening…" : "Open in Bonsai"}
      </button>
      <button className="text-button with-icon" disabled={!up || !selection.length || !!busy} title={why ?? (selection.length ? "Select the same elements in Bonsai" : "Select something first")}
        onClick={() => run("send", async () => { const r = await api.blenderSelect(selection); return `Bonsai selected ${r.selected} of ${r.asked}`; })}>
        <SendIcon /> {busy === "send" ? "Sending…" : "To Bonsai"}
      </button>
      <button className="text-button with-icon" disabled={!up || !!busy} title={why ?? "Take Bonsai's selection into the app"}
        onClick={() => run("get", async () => { const r = await api.blenderSelection(); select(r.guids); return r.guids.length ? `Took ${r.guids.length} from Bonsai` : "Nothing selected in Bonsai"; })}>
        <ReceiveIcon /> {busy === "get" ? "Reading…" : "From Bonsai"}
      </button>
      {/* mounted always, so screen readers announce what is put in it */}
      <span className={`bonsai-msg${msg?.bad ? " error" : ""}`} role="status">{msg?.text}</span>
    </div>
  );
}
