import { useEffect, useState } from "react";
import { marked } from "marked";
import { api, ApiError, type BlenderStatus } from "../../core/api";
import { useBlender } from "./blender";
import { ConnectionDiagram } from "./ConnectionDiagram";

const TOOLS: Record<string, { title: string; sub: string; doc: string; section: RegExp }> = {
  blender: { title: "Blender and Bonsai", sub: "The Blender MCP bridge: how Claude Code and this app reach Bonsai", doc: "setup", section: /^## 4\. Blender MCP[\s\S]*?(?=^## \d)/m },
  cadcraft: { title: "CADCraft", sub: "The CADCraft MCP bridge: drawings read live by Claude Code", doc: "setup", section: /^## 5\. CADCraft MCP[\s\S]*?(?=^## \d)/m },
};

/** A Tools page: live status, how the pieces connect, what you can do, and the setup notes from docs/02_SETUP.md. */
export function ToolPage({ id }: { id: string }) {
  const t = TOOLS[id];
  const blender = useBlender(id === "blender");
  const [cad, setCad] = useState<BlenderStatus | null>(null);
  const [doc, setDoc] = useState<string>("");
  const [info, setInfo] = useState<string>("");
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!t) return;
    api.doc(t.doc).then((md) => setDoc(marked.parse((md.match(t.section)?.[0] ?? md)) as string), () => setDoc("<p>Could not read docs/02_SETUP.md.</p>"));
  }, [t]); // t is TOOLS[id]: a constant per page
  // CADCraft's bridge, every 5 seconds while this page is open (as the page says)
  useEffect(() => {
    if (id !== "cadcraft") return;
    let live = true;
    const poll = () => api.cadcraftStatus().then((s) => live && setCad(s), () => live && setCad(null));
    poll();
    const t = window.setInterval(() => document.visibilityState === "visible" && poll(), 5000);
    return () => {
      live = false;
      window.clearInterval(t);
    };
  }, [id]);
  if (!t) return <p className="panel-note">No such tool.</p>;
  const status = id === "blender" ? blender : cad;
  return (
    <div className="tool-page">
      <header className="header">
        <div className="header-text">
          <h1>{t.title}</h1>
          <p>{t.sub}</p>
        </div>
      </header>
      <div className="tool-body">
        <section className="tool-status">
          <h2>Status</h2>
          <p>
            <span className={`dot ${status?.reachable ? "ok" : "bad"}`} aria-hidden />
            {status?.reachable
              ? `Connected: something listens on localhost:${status.port}.`
              : id === "blender"
                ? "Not connected. Open Blender, then in the 3D view press N, open the MCP tab and press Start MCP Server."
                : <>Not connected. Start CADCraft with: <code translate="no">open -a CADCraft --args --control 7979</code></>}
          </p>
          <p className="muted">Bridge: {status?.server ?? (id === "blender" ? "mcp-for-blender 2.2.7" : "cadcraft-cli mcp")}. Checked every 5 seconds without sending anything.</p>
          {id === "blender" && (
            <p>
              <button className="text-button outlined" disabled={!status?.reachable || asking} onClick={() => {
                setAsking(true);
                api.blenderInfo().then(
                  (r) => setInfo(`Blender ${r.blender}; Bonsai ${r.bonsai ?? "not found"}; open in Bonsai: ${r.file ?? "nothing"}`),
                  (e: ApiError) => setInfo(e.message),
                ).finally(() => setAsking(false));
              }}>{asking ? "Asking Blender…" : "Ask Blender for its versions"}</button>
              <span className="muted" role="status"> {info}</span>
            </p>
          )}
        </section>
        <section>
          <h2>How it connects</h2>
          <ConnectionDiagram kind={id === "cadcraft" ? "cadcraft" : "blender"} />
        </section>
        {id === "blender" && (
          <section>
            <h2>Going to Bonsai and back</h2>
            <ol className="steps">
              <li>Open Blender and start the MCP server (N panel, MCP tab). The dot in the toolbar turns green.</li>
              <li>In a project, <strong>Open in Bonsai</strong> loads the model the app shows (for a parametric project, the current build) into Bonsai, replacing what it had open.</li>
              <li>Select elements in the app and press <strong>To Bonsai</strong>: Bonsai selects the same elements, matched by GlobalId.</li>
              <li>Select elements in Bonsai and press <strong>From Bonsai</strong>: the app selects them in the 3D view, the drawings and the tables.</li>
              <li>For a parametric project, <strong>Edit in Bonsai</strong> opens a working copy; move parts there, save, then <strong>Bring changes back</strong>: what an input can express comes back as input values.</li>
              <li>For a model, <strong>Make the drawings in Bonsai</strong> (with the model open there) has Bonsai draw the plans and sections set up in it, or a standard set if it has none; the Drawings tab shows them.</li>
              <li>Claude Code can work in the same Blender at the same time through its own connection to the MCP server (for example to inspect or render).</li>
            </ol>
          </section>
        )}
        <section className="tool-doc">
          <h2>Setup notes (docs/02_SETUP.md)</h2>
          <div className="markdown" dangerouslySetInnerHTML={{ __html: doc }} />
        </section>
      </div>
    </div>
  );
}
