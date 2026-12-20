import { useState } from "react";
import { api, ApiError } from "../api";
import { useStore } from "../store";
import { BlenderIcon, ReceiveIcon, SendIcon } from "./icons";

/** Toolbar group: hand the current model to Bonsai, and move the selection both ways (by GlobalId). */
export function BonsaiGroup() {
  const { project, result, modelFile, selection, select, blender } = useStore();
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
      say(e instanceof ApiError ? e.message : "failed", true);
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
      <button className="text-button with-icon" disabled={!up || !model || !!busy} title={why ?? "Open this model in Bonsai (it replaces what Bonsai has open)"}
        onClick={() => model && run("open", async () => `Opened in Bonsai: ${(await api.blenderOpen(model)).loaded.split("/").pop()}`)}>
        <BlenderIcon /> {busy === "open" ? "Opening…" : "Open in Bonsai"}
      </button>
      <button className="text-button with-icon" disabled={!up || !selection.length || !!busy} title={why ?? (selection.length ? "Select the same elements in Bonsai" : "Select something first")}
        onClick={() => run("send", async () => { const r = await api.blenderSelect(selection); return `Bonsai selected ${r.selected} of ${r.asked}`; })}>
        <SendIcon /> To Bonsai
      </button>
      <button className="text-button with-icon" disabled={!up || !!busy} title={why ?? "Take Bonsai's selection into the app"}
        onClick={() => run("get", async () => { const r = await api.blenderSelection(); select(r.guids); return r.guids.length ? `Took ${r.guids.length} from Bonsai` : "Nothing selected in Bonsai"; })}>
        <ReceiveIcon /> From Bonsai
      </button>
      {msg && <span className={`bonsai-msg${msg.bad ? " error" : ""}`} role="status">{msg.text}</span>}
    </div>
  );
}
