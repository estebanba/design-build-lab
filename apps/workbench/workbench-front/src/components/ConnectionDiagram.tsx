/** How the pieces talk, drawn flat: boxes for programs, labelled arrows for what passes between them.
 * The app's own path is the accent; the rest is ink. One claim: the app and Claude reach Blender through
 * the same pinned MCP server, and both read the same IFC files the build writes. */
export function ConnectionDiagram({ kind }: { kind: "blender" | "cadcraft" }) {
  const B = (x: number, y: number, w: number, t: string, sub: string, accent = false) => (
    <g>
      <rect x={x} y={y} width={w} height={52} rx={4} className={accent ? "cd-box cd-accent" : "cd-box"} />
      <text x={x + 10} y={y + 22} className="cd-title">{t}</text>
      <text x={x + 10} y={y + 40} className="cd-sub">{sub}</text>
    </g>
  );
  const A = (x1: number, y1: number, x2: number, y2: number, label: string, accent = false, ly = -6) => (
    <g className={accent ? "cd-accent-line" : ""}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} className="cd-line" markerEnd={`url(#cd-head${accent ? "-a" : ""})`} />
      <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 + ly} textAnchor="middle" className="cd-label">{label}</text>
    </g>
  );
  if (kind === "cadcraft")
    return (
      <figure className="conn">
        <svg viewBox="0 0 900 200" role="img" aria-label="Claude Code drives CADCraft through cadcraft-cli; build scripts read the drawings and write IFC, which the app shows.">
          <Defs />
          {B(10, 20, 150, "Claude Code", "you ask in chat")}
          {A(160, 46, 250, 46, "stdio (MCP)")}
          {B(250, 20, 200, "cadcraft-cli mcp", "the MCP bridge")}
          {A(450, 46, 540, 46, "TCP 127.0.0.1:7979")}
          {B(540, 20, 170, "CADCraft", "the drawing, live")}
          {B(250, 120, 200, "build.py (lab.cadcraft)", "reads the drawing")}
          {A(625, 72, 450, 135, "entities", false, 16)}
          {A(450, 146, 560, 146, "writes")}
          {B(560, 120, 140, "IFC file", "models/")}
          {A(700, 146, 760, 146, "reads", true)}
          {B(760, 120, 130, "workbench", "this app", true)}
        </svg>
        <figcaption>CADCraft is driven by Claude Code; the app sees its results as models, it does not talk to CADCraft.</figcaption>
      </figure>
    );
  return (
    <figure className="conn">
      <svg viewBox="0 0 960 300" role="img" aria-label="Claude Code and the workbench reach Blender through the same pinned MCP server on localhost; Bonsai and the app read the same IFC files.">
        <Defs />
        {B(10, 20, 150, "Claude Code", "you ask in chat")}
        {A(160, 46, 260, 46, "stdio (MCP)")}
        {B(260, 20, 210, "MCP server", "mcp-for-blender 2.2.7")}
        {A(470, 46, 570, 46, "TCP localhost:9876")}
        {B(570, 20, 170, "Blender add-on", "MCP for Blender")}
        {A(740, 46, 800, 46, "bpy")}
        {B(800, 20, 150, "Bonsai", "IfcOpenShell 0.9.1a")}
        {B(10, 120, 150, "workbench", "this app, browser", true)}
        {A(160, 146, 260, 146, "HTTP /api/blender", true)}
        {B(260, 120, 210, "back end + lab.blender_mcp", "4 fixed scripts only", true)}
        {A(365, 120, 365, 72, "stdio (MCP)", true, 0)}
        {B(260, 228, 210, "build.py (the lab's Python)", "designs, checks, writes IFC")}
        {A(470, 254, 600, 254, "writes")}
        {B(600, 228, 160, "IFC file", "models/ or the build cache")}
        {A(760, 240, 860, 72, "opens (Open in Bonsai)", false, 0)}
        {A(600, 240, 100, 172, "reads (3D view)", true, 10)}
      </svg>
      <figcaption>
        The app and Claude Code use the same pinned MCP server, so the same rules apply (telemetry off, localhost only). The app sends only four fixed scripts: open the model, read the selection, set the selection, report versions. Edits made in Bonsai do not flow back into build.py: the script stays the source (decision B1).
      </figcaption>
    </figure>
  );
}

function Defs() {
  return (
    <defs>
      <marker id="cd-head" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" className="cd-head" /></marker>
      <marker id="cd-head-a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" className="cd-head-a" /></marker>
    </defs>
  );
}
