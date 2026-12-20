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
  /** A route through right-angle corners, its label at (lx, ly). */
  const R = (pts: [number, number][], label: string, lx: number, ly: number, accent = false, anchor: "start" | "middle" | "end" = "middle") => (
    <g className={accent ? "cd-accent-line" : ""}>
      <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" className="cd-line" markerEnd={`url(#cd-head${accent ? "-a" : ""})`} />
      <text x={lx} y={ly} textAnchor={anchor} className="cd-label">{label}</text>
    </g>
  );
  const A = (x1: number, y1: number, x2: number, y2: number, label: string, accent = false, ly = -9) => (
    <g className={accent ? "cd-accent-line" : ""}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} className="cd-line" markerEnd={`url(#cd-head${accent ? "-a" : ""})`} />
      <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 + ly} textAnchor="middle" className="cd-label">{label}</text>
    </g>
  );
  if (kind === "cadcraft")
    return (
      <figure className="conn">
        <svg viewBox="0 0 960 210" role="img" aria-label="Claude Code drives CADCraft through cadcraft-cli; build scripts read the drawings and write IFC, which the app shows.">
          <Defs />
          {B(10, 20, 150, "Claude Code", "you ask in chat")}
          {A(160, 46, 270, 46, "stdio (MCP)")}
          {B(270, 20, 200, "cadcraft-cli mcp", "the MCP bridge")}
          {A(470, 46, 610, 46, "TCP 127.0.0.1:7979")}
          {B(610, 20, 170, "CADCraft", "the drawing, live")}
          {B(270, 130, 200, "build.py (lab.cadcraft)", "reads the drawing")}
          {R([[695, 72], [695, 100], [370, 100], [370, 130]], "entities", 540, 92)}
          {A(470, 156, 600, 156, "writes")}
          {B(600, 130, 140, "IFC file", "models/")}
          {A(740, 156, 820, 156, "reads", true)}
          {B(820, 130, 130, "workbench", "this app", true)}
        </svg>
        <figcaption>CADCraft is driven by Claude Code; the app sees its results as models, it does not talk to CADCraft.</figcaption>
      </figure>
    );
  return (
    <figure className="conn">
      <svg viewBox="0 0 1000 316" role="img" aria-label="Claude Code and the workbench reach Blender through the same pinned MCP server on localhost; Bonsai and the app read the same IFC files.">
        <Defs />
        {B(10, 20, 150, "Claude Code", "you ask in chat")}
        {A(160, 46, 280, 46, "stdio (MCP)")}
        {B(280, 20, 210, "MCP server", "mcp-for-blender 2.2.7")}
        {A(490, 46, 630, 46, "TCP localhost:9876")}
        {B(630, 20, 160, "Blender add-on", "MCP for Blender")}
        {A(790, 46, 850, 46, "bpy")}
        {B(850, 20, 140, "Bonsai", "IfcOpenShell 0.9.1a")}
        {B(10, 120, 150, "workbench", "this app, browser", true)}
        {A(160, 146, 280, 146, "HTTP /api/blender", true)}
        {B(280, 120, 210, "back end + lab.blender_mcp", "4 fixed scripts only", true)}
        {R([[385, 120], [385, 72]], "stdio (MCP)", 394, 100, true, "start")}
        {B(280, 228, 210, "build.py (the lab's Python)", "designs, checks, writes IFC")}
        {A(490, 254, 630, 254, "writes")}
        {B(630, 228, 160, "IFC file", "models/ or the build cache")}
        {R([[790, 254], [920, 254], [920, 72]], "opens (Open in Bonsai)", 912, 168, false, "end")}
        {R([[710, 280], [710, 300], [85, 300], [85, 172]], "reads (3D view)", 200, 291, true)}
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
