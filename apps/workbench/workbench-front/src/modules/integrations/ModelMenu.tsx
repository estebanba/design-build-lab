import { useState } from "react";
import { api, ApiError } from "../../core/api";
import { useBuild } from "../build/state";
import { useDesign } from "../design/state";
import { useModel } from "../model/state";
import { useProject } from "../project/state";
import { useBlender } from "./blender";
import { refreshDrawings } from "../views/drawings/source";
import { MenuButton } from "../../ui/Menu";
import { BlenderIcon, DownloadIcon, ModelIcon, RebuildIcon, ReceiveIcon, SendIcon } from "../../ui/icons";

/** The toolbar's Model menu: what can be done with the model as a file and outside the app. Rebuild, download
 * the IFC, and the Bonsai link (open the model in Bonsai, selection both ways by GlobalId). Blender's status is
 * polled only while the menu is open. Messages stay in the toolbar after the menu closes. */
export function ModelMenu() {
  const { project } = useProject();
  const { result, building, rebuild } = useBuild();
  const { modelUrl, modelFile, selection, select } = useModel();
  const { values, loadValues } = useDesign();
  const [open, setOpen] = useState(false);
  const blender = useBlender(open);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [timer, setTimer] = useState(0);
  if (!project) return null;
  const up = !!blender?.reachable;
  const why = blender ? "Blender is closed, or its MCP server is not started (Blender: N panel, MCP tab, Start MCP Server)" : "Checking Blender…";
  const say = (text: string, bad = false) => {
    window.clearTimeout(timer);
    setMsg({ text, bad });
    setTimer(window.setTimeout(() => setMsg(null), text.length > 120 ? 16000 : 7000));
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
  const item = (props: { disabled?: boolean; reason?: string; onClick?: () => void; children: React.ReactNode }) => (
    <button role="menuitem" tabIndex={-1} aria-disabled={props.disabled || undefined} onClick={props.disabled ? undefined : props.onClick}>
      {props.children}
      {props.disabled && props.reason && <span className="menu-reason">{props.reason}</span>}
    </button>
  );
  return (
    <div className="tool-group">
      <MenuButton label="Model" icon={<ModelIcon />} onOpen={setOpen}>
        {(close) => (
          <>
            {project.parametric && item({ disabled: building, reason: "building now", onClick: () => { rebuild(); close(); }, children: <><RebuildIcon /> Rebuild <span className="muted">same inputs, from the cache</span></> })}
            {modelUrl ? (
              <a role="menuitem" tabIndex={-1} href={modelUrl} download={project.parametric ? (result ? `${project.id}-${result.build.slice(0, 8)}.ifc` : undefined) : modelFile ?? undefined} onClick={() => close(false)}>
                <DownloadIcon /> Download the IFC
              </a>
            ) : item({ disabled: true, reason: "no model yet", children: <><DownloadIcon /> Download the IFC</> })}
            <p className="menu-head" role="presentation">
              <span className={`dot ${up ? "ok" : ""}`} aria-hidden /> Bonsai {blender ? (up ? "connected" : "not connected") : "…"}
            </p>
            {item({
              disabled: !up || !model || !!busy, reason: !up ? why : !model ? "no model yet" : undefined,
              onClick: () => { close(false); if (model) run("open", async () => {
                // Bonsai has a file open: ask before replacing it (unsaved edits there would be lost)
                const now = await api.blenderInfo().catch(() => null);
                if (now?.file && !window.confirm(`Bonsai has ${now.file.split("/").pop()} open. Replace it with this model? Unsaved changes in Bonsai are lost.`)) return "Kept what Bonsai has open";
                return `Opened in Bonsai: ${(await api.blenderOpen(model)).loaded.split("/").pop()}`;
              }); },
              children: <><BlenderIcon /> {busy === "open" ? "Opening…" : "Open in Bonsai"}</>,
            })}
            {project.parametric && item({
              disabled: !up || !result || !!busy, reason: !up ? undefined : !result ? "no model yet" : undefined,
              onClick: () => { close(false); if (result) run("edit", async () => {
                const now = await api.blenderInfo().catch(() => null);
                if (now?.file && !now.file.endsWith(`${project.id}-bonsai.ifc`) && !window.confirm(`Bonsai has ${now.file.split("/").pop()} open. Open the working copy instead? Unsaved changes in Bonsai are lost.`)) return "Kept what Bonsai has open";
                const r = await api.bonsaiEdit(project.id, { build: result.build, file: result.model, values });
                return r.made ? `Made ${r.file} from these inputs and opened it in Bonsai: edit, save, then Bring changes back` : `Opened ${r.file} in Bonsai`;
              }); },
              children: <><BlenderIcon /> {busy === "edit" ? "Opening…" : "Edit in Bonsai"} <span className="muted">a working copy</span></>,
            })}
            {project.parametric && item({
              disabled: !!busy,
              onClick: () => { close(false); run("sync", async () => {
                const r = await api.bonsaiSync(project.id);
                if (r.error) return `The changes from Bonsai give inputs the design refuses: ${r.error}`;
                const fmt = (v: number) => new Intl.NumberFormat("en", { maximumFractionDigits: 2, useGrouping: false }).format(v);
                const changed = r.changes.map((c) => `${c.label} ${fmt(c.from)} → ${fmt(c.to)}${c.unit ? `\u00a0${c.unit}` : ""}`);
                if (changed.length) loadValues(r.values, null, "changes from Bonsai");
                const left = [
                  ...r.unmapped.slice(0, 4).map((u) => `${u.name} (${fmt(u.by)} mm)`),
                  ...(r.unmapped.length > 4 ? [`${r.unmapped.length - 4} more`] : []),
                ];
                const extra = [
                  left.length ? `No input expresses: ${left.join(", ")}; those stay as the design builds them.` : "",
                  r.removed.length ? `Deleted in Bonsai, kept here: ${r.removed.length}.` : "",
                  r.added.length ? `Added in Bonsai, not taken: ${r.added.slice(0, 3).join(", ")}.` : "",
                ].filter(Boolean).join(" ");
                return `${changed.length ? `From Bonsai: ${changed.join(", ")} (one undo step).` : "Nothing in Bonsai changed an input."} ${extra}`.trim();
              }); },
              children: <><ReceiveIcon /> {busy === "sync" ? "Reading Bonsai…" : "Bring changes back from Bonsai"}</>,
            })}
            {project.parametric && item({
              disabled: !up || !result || !!busy,
              onClick: () => { close(false); if (result) run("fresh", async () => {
                if (!window.confirm(`Replace ${project.id}-bonsai.ifc with a fresh copy of these inputs? What you changed in Bonsai and didn't bring back is lost.`)) return "Kept the working copy";
                const r = await api.bonsaiEdit(project.id, { build: result.build, file: result.model, values, fresh: true });
                return `Made a fresh ${r.file} and opened it in Bonsai`;
              }); },
              children: <><RebuildIcon /> {busy === "fresh" ? "Copying…" : "Start a fresh Bonsai copy"}</>,
            })}
            {!project.parametric && item({
              disabled: !up || !modelFile || !!busy, reason: !up ? undefined : !modelFile ? "no model yet" : undefined,
              onClick: () => { close(false); if (modelFile) run("draw", async () => {
                const now = await api.blenderInfo().catch(() => null);
                if (!now?.file?.endsWith(`/${modelFile}`)) return `Open ${modelFile} in Bonsai first (Open in Bonsai), then make its drawings`;
                const r = await api.makeDrawings(project.id, modelFile);
                refreshDrawings(project.id, modelFile);
                const parts = [
                  r.added.length ? `Set up ${r.added.length} drawings (plans and sections) and saved them in the IFC.` : "",
                  r.made.length ? `Bonsai made ${r.made.length}: ${r.made.join(", ")}.` : "",
                  r.failed.length ? `Failed: ${r.failed.join("; ")}` : "",
                ].filter(Boolean);
                return parts.join(" ") || "Nothing to draw";
              }); },
              children: <><RebuildIcon /> {busy === "draw" ? "Bonsai is drawing…" : "Make the drawings in Bonsai"} <span className="muted">the file open there</span></>,
            })}
            {item({
              disabled: !up || !selection.length || !!busy, reason: !up ? undefined : !selection.length ? "select something first" : undefined,
              onClick: () => { close(false); run("send", async () => { const r = await api.blenderSelect(selection); return `Bonsai selected ${r.selected} of ${r.asked}`; }); },
              children: <><SendIcon /> {busy === "send" ? "Sending…" : "Send the selection to Bonsai"}</>,
            })}
            {item({
              disabled: !up || !!busy,
              onClick: () => { close(false); run("get", async () => { const r = await api.blenderSelection(); select(r.guids); return r.guids.length ? `Took ${r.guids.length} from Bonsai` : "Nothing selected in Bonsai"; }); },
              children: <><ReceiveIcon /> {busy === "get" ? "Reading…" : "Take Bonsai's selection"}</>,
            })}
          </>
        )}
      </MenuButton>
      {/* mounted always, so screen readers announce what is put in it */}
      <span className={`bonsai-msg${msg?.bad ? " error" : ""}`} role="status">{msg?.text}</span>
    </div>
  );
}
