import { lazy, Suspense, useEffect } from "react";
import { usePrefs } from "./prefs";
import { useModel } from "../modules/model/state";
import { useDesign } from "../modules/design/state";
import { useProject } from "../modules/project/state";
import { Rail } from "../modules/project/Rail";
import { Header } from "./Header";
import { Toolbar } from "./Toolbar";
import { Workspace } from "./Workspace";
import { useWorkspace } from "./commands";
// loaded when first shown: Compare and the Tools pages carry three.js, web-ifc and the markdown reader
const ComparePanel = lazy(() => import("../modules/compare/ComparePanel").then((m) => ({ default: m.ComparePanel })));
import { StatusBar } from "./StatusBar";
import { DevPanel } from "../modules/integrations/DevPanel";
import { Section, SidePanel } from "../ui/SidePanel";
import { InputsIcon, PropertiesIcon } from "../ui/icons";
import { InputsPanel } from "../modules/design/InputsPanel";
import { ModelTree } from "../modules/inspect/ModelTree";
import { PropertiesPanel } from "../modules/inspect/PropertiesPanel";
import { DesignBar } from "../modules/design/DesignBar";
const ToolPage = lazy(() => import("../modules/integrations/ToolPage").then((m) => ({ default: m.ToolPage })));
const loading = <p className="panel-note">Loading…</p>;

/** Escape restores a maximized tile, or else clears the selection, unless a menu, a popup or a field used it.
 * Its own component, so a selection doesn't re-render the frame. */
function EscapeClears() {
  const { select } = useModel();
  const { restoreTiles } = useWorkspace();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return; // a menu or popup already used this Escape
      const t = e.target as HTMLElement;
      if (t.closest("input, select, textarea, [role=menu], dialog") || document.querySelector("dialog[open]")) return;
      if (!restoreTiles()) select([]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [select, restoreTiles]);
  return null;
}

/** ⌘Z and ⇧⌘Z (Ctrl+Z, Ctrl+Y) undo and redo a change of the inputs, unless a field has the focus: there
 * they undo the typing, as everywhere. */
function UndoKeys() {
  const { undoStep, redoStep } = useDesign();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.defaultPrevented) return;
      const k = e.key.toLowerCase();
      if (k !== "z" && k !== "y") return;
      if ((e.target as HTMLElement).closest("input, select, textarea, [contenteditable]")) return;
      e.preventDefault();
      if (k === "y" || e.shiftKey) redoStep();
      else undoStep();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undoStep, redoStep]);
  return null;
}

function ElementCount() {
  return <span className="section-count">{useModel().elements.length}</span>;
}

/** One fixed frame the height of the window: the project rail on the left; then header, toolbar, the body
 * (left side panel, tiled workspace, right side panel) and the status bar. */
export function App() {
  const { project, tool } = useProject();
  const { mode } = useWorkspace();
  const comparing = mode === "compare" && !!project?.parametric;
  const { sides, toggleSide } = usePrefs();
  const parametric = !!project?.parametric;
  return (
    <div className="app">
      <EscapeClears />
      <UndoKeys />
      <a className="skip-link" href="#workspace" onClick={(e) => { e.preventDefault(); document.getElementById("workspace")?.focus(); }}>Skip to the workspace</a>
      <Rail />
      {tool ? <main className="main"><Suspense fallback={loading}><ToolPage id={tool} /></Suspense></main> : <main className="main">
        <Header />
        <Toolbar />
        <div className="body">
          {project && parametric && (
            <SidePanel side="left" title="Design" open={sides.left} onToggle={() => toggleSide("left")} icon={<InputsIcon />}>
              <div className="design-col">
                <DesignBar />
                <div className="side-scroll">
                  <InputsPanel />
                </div>
              </div>
            </SidePanel>
          )}
          {/* the dock stays mounted while comparing, so its tiles come back as they were */}
          <div className={`centre${comparing ? " hidden-centre" : ""}`}><Workspace /></div>
          {comparing && <div className="centre compare-stage"><Suspense fallback={loading}><ComparePanel /></Suspense></div>}
          {project && !comparing && (
            <SidePanel side="right" title="Inspect" open={sides.right} onToggle={() => toggleSide("right")} icon={<PropertiesIcon />} defaultWidth={320}>
              <Section id="elements" title="Model tree" extra={<ElementCount />}>
                <ModelTree />
              </Section>
              <Section id="properties" title="Properties">
                <div className="side-scroll">
                  <PropertiesPanel />
                </div>
              </Section>
            </SidePanel>
          )}
        </div>
        <StatusBar />
      </main>}
      {import.meta.env.DEV && <DevPanel />}
    </div>
  );
}
