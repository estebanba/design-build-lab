import { useEffect } from "react";
import { usePrefs } from "./prefs";
import { useBuild } from "../modules/build/state";
import { useDesign } from "../modules/design/state";
import { useModel } from "../modules/model/state";
import { useProject } from "../modules/project/state";
import { Rail } from "../modules/project/Rail";
import { Header } from "./Header";
import { Toolbar } from "./Toolbar";
import { Workspace } from "./Workspace";
import { StatusBar } from "./StatusBar";
import { DevPanel } from "../modules/integrations/DevPanel";
import { Section, SidePanel } from "../ui/SidePanel";
import { ElementsIcon, InputsIcon, PropertiesIcon } from "../ui/icons";
import { InputsPanel } from "../modules/design/InputsPanel";
import { ElementsPanel } from "../modules/inspect/ElementsPanel";
import { PropertiesPanel } from "../modules/inspect/PropertiesPanel";
import { PartsPanel } from "../modules/inspect/PartsPanel";
import { VariantsPanel } from "../modules/design/VariantsPanel";
import { ToolPage } from "../modules/integrations/ToolPage";

/** Escape clears the selection, unless a menu, a popup or a field used it. Its own component, so a selection
 * doesn't re-render the frame. */
function EscapeClears() {
  const { select } = useModel();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return; // a menu or popup already used this Escape
      const t = e.target as HTMLElement;
      if (t.closest("input, select, textarea, [role=menu], dialog") || document.querySelector("dialog[open]")) return;
      select([]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [select]);
  return null;
}

function ElementCount() {
  return <span className="section-count">{useModel().elements.length}</span>;
}

/** One fixed frame the height of the window: the project rail on the left; then header, toolbar, the body
 * (left side panel, tiled workspace, right side panel) and the status bar. */
export function App() {
  const { project, tool } = useProject();
  const { sides, toggleSide } = usePrefs();
  const { result } = useBuild();
  const { variants } = useDesign();
  const parametric = !!project?.parametric;
  return (
    <div className="app">
      <EscapeClears />
      <a className="skip-link" href="#workspace" onClick={(e) => { e.preventDefault(); document.getElementById("workspace")?.focus(); }}>Skip to the workspace</a>
      <Rail />
      {tool ? <main className="main"><ToolPage id={tool} /></main> : <main className="main">
        <Header />
        <Toolbar />
        <div className="body">
          {project && (
            <SidePanel
              side="left"
              title={parametric ? "Inputs and elements" : "Elements"}
              open={sides.left}
              onToggle={() => toggleSide("left")}
              icon={parametric ? <InputsIcon /> : <ElementsIcon />}
            >
              {parametric && !!result?.parts?.length && (
                <Section id="parts" title="Sub-projects" grow={false}>
                  <PartsPanel />
                </Section>
              )}
              {parametric && (
                <Section id="variants" title="Variants" grow={false} extra={<span className="section-count">{variants.length}</span>}>
                  <VariantsPanel />
                </Section>
              )}
              {parametric && (
                <Section id="inputs" title="Inputs">
                  <InputsPanel />
                </Section>
              )}
              {parametric ? (
                <Section id="elements" title="Elements" extra={<ElementCount />}>
                  <ElementsPanel />
                </Section>
              ) : (
                <div className="side-fill"><ElementsPanel /></div>
              )}
            </SidePanel>
          )}
          <Workspace />
          {project && (
            <SidePanel side="right" title="Properties" open={sides.right} onToggle={() => toggleSide("right")} icon={<PropertiesIcon />} defaultWidth={340}>
              <div className="side-scroll">
                <PropertiesPanel />
              </div>
            </SidePanel>
          )}
        </div>
        <StatusBar />
      </main>}
      {import.meta.env.DEV && <DevPanel />}
    </div>
  );
}
