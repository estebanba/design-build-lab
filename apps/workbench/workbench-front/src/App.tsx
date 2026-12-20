import { useEffect } from "react";
import { useStore } from "./store";
import { Rail } from "./components/Rail";
import { Header } from "./components/Header";
import { Toolbar } from "./components/Toolbar";
import { Workspace } from "./components/Workspace";
import { StatusBar } from "./components/StatusBar";
import { DevPanel } from "./components/DevPanel";
import { Section, SidePanel } from "./components/SidePanel";
import { ElementsIcon, InputsIcon, PropertiesIcon } from "./components/icons";
import { InputsPanel } from "./panels/InputsPanel";
import { ElementsPanel } from "./panels/ElementsPanel";
import { PropertiesPanel } from "./panels/PropertiesPanel";
import { PartsPanel } from "./panels/PartsPanel";
import { VariantsPanel } from "./panels/VariantsPanel";
import { ToolPage } from "./components/ToolPage";

/** One fixed frame the height of the window: the project rail on the left; then header, toolbar, the body
 * (left side panel, tiled workspace, right side panel) and the status bar. */
export function App() {
  const { select, project, elements, sides, toggleSide, result, tool, variants } = useStore();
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
  const parametric = !!project?.parametric;
  return (
    <div className="app">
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
                <Section id="elements" title="Elements" extra={<span className="section-count">{elements.length}</span>}>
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
