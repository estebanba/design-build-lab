import { useEffect, useRef, useState } from "react";
import { DockviewReact, type DockviewApi, type DockviewReadyEvent, type DockviewTheme, type IDockviewPanelProps } from "dockview-react";
import { useStore } from "../store";
import type { BuildResult, Project } from "../types";
import { ChecksPanel } from "../panels/ChecksPanel";
import { DrawingPanel } from "../panels/DrawingPanel";
import { ElementsPanel } from "../panels/ElementsPanel";
import { InputsPanel } from "../panels/InputsPanel";
import { PropertiesPanel } from "../panels/PropertiesPanel";
import { TablePanel } from "../panels/TablePanel";
import { ViewerPanel } from "../panels/ViewerPanel";

const components: Record<string, React.FunctionComponent<IDockviewPanelProps<any>>> = {
  inputs: InputsPanel,
  viewer: ViewerPanel,
  drawing: DrawingPanel,
  table: TablePanel,
  checks: ChecksPanel,
  properties: PropertiesPanel,
  elements: ElementsPanel,
};

export type ViewKind = "inputs" | "viewer" | "drawing" | "table" | "checks" | "properties" | "elements";
export interface ViewDef {
  id: string;
  title: string;
  component: ViewKind;
  params?: { id: string };
}

/** The views a project offers: every project has the 3D view, Elements and Properties; a parametric
 * one adds Inputs, its drawings, its tables and Checks. */
export function viewsFor(project: Project | null, result: BuildResult | null): ViewDef[] {
  if (!project) return [];
  const base: ViewDef[] = [
    { id: "viewer", title: "3D", component: "viewer" },
    { id: "elements", title: "Elements", component: "elements" },
    { id: "properties", title: "Properties", component: "properties" },
  ];
  if (!project.parametric) return base;
  return [
    { id: "inputs", title: "Inputs", component: "inputs" },
    ...base,
    ...(result?.drawings ?? []).map((d): ViewDef => ({ id: `drawing:${d.id}`, title: d.title, component: "drawing", params: { id: d.id } })),
    ...(result?.tables ?? []).map((t): ViewDef => ({ id: `table:${t.id}`, title: t.title, component: "table", params: { id: t.id } })),
    { id: "checks", title: "Checks", component: "checks" },
  ];
}

const add = (api: DockviewApi, v: ViewDef, position?: Parameters<DockviewApi["addPanel"]>[0]["position"], size?: { initialWidth?: number; initialHeight?: number }) =>
  api.addPanel({ id: v.id, component: v.component, title: v.title, params: v.params, position, ...size });

/** Revit-like default: Inputs over Properties and Elements on the left, 3D in the middle, the drawings
 * as tabs on the right, the tables and Checks as tabs under the 3D view. */
export function defaultLayout(api: DockviewApi, views: ViewDef[]) {
  api.clear();
  const get = (id: string) => views.find((v) => v.id === id);
  const viewer = add(api, get("viewer")!);
  const inputs = get("inputs");
  let left;
  if (inputs) {
    left = add(api, inputs, { referencePanel: viewer, direction: "left" }, { initialWidth: 310 });
    const props = add(api, get("properties")!, { referencePanel: left, direction: "below" }, { initialHeight: 300 });
    add(api, get("elements")!, { referencePanel: props, direction: "within" });
    props.api.setActive();
  } else {
    left = add(api, get("elements")!, { referencePanel: viewer, direction: "left" }, { initialWidth: 300 });
    add(api, get("properties")!, { referencePanel: left, direction: "below" }, { initialHeight: 320 });
  }
  const drawings = views.filter((v) => v.component === "drawing");
  if (drawings.length) {
    const first = add(api, drawings[0], { referencePanel: viewer, direction: "right" }, { initialWidth: 520 });
    drawings.slice(1).forEach((d) => add(api, d, { referencePanel: first, direction: "within" }));
    first.api.setActive();
  }
  const tables = views.filter((v) => v.component === "table" || v.component === "checks");
  if (tables.length) {
    const first = add(api, tables[0], { referencePanel: viewer, direction: "below" }, { initialHeight: 250 });
    tables.slice(1).forEach((t) => add(api, t, { referencePanel: first, direction: "within" }));
    first.api.setActive();
  }
  viewer.api.setActive();
}

const LAYOUT_VERSION = 1;
const layoutKey = (id: string) => `workbench.layout.${id}.v${LAYOUT_VERSION}`;

export function resetLayout(api: DockviewApi, project: Project, result: BuildResult | null) {
  localStorage.removeItem(layoutKey(project.id));
  defaultLayout(api, viewsFor(project, result));
}

/** Opens a view, or brings it to the front when it is open. */
export function showView(api: DockviewApi, v: ViewDef) {
  const open = api.getPanel(v.id);
  if (open) open.api.setActive();
  else add(api, v);
}

const theme: DockviewTheme = { name: "workbench", className: "dockview-theme-light wb-dock" };

/** The workspace: views as split and tabbed windows, dragged into place; the arrangement is kept per project.
 * The dock and its effects live in ProjectDock, keyed by project, so a switch starts from a clean dock. */
export function Workspace() {
  const { project } = useStore();
  return <div className="workspace">{project && <ProjectDock key={project.id} project={project} />}</div>;
}

function ProjectDock({ project }: { project: Project }) {
  const { result, dockRef } = useStore();
  const [api, setApi] = useState<DockviewApi | null>(null);
  const laidOut = useRef(false);

  // lay out once the views are known: right away for a model, after the first build for a parametric project
  useEffect(() => {
    if (!api || laidOut.current) return;
    if (project.parametric && !result) return;
    laidOut.current = true;
    const saved = localStorage.getItem(layoutKey(project.id));
    if (saved) {
      try {
        api.fromJSON(JSON.parse(saved));
        return;
      } catch {
        localStorage.removeItem(layoutKey(project.id));
      }
    }
    defaultLayout(api, viewsFor(project, result));
  }, [api, result]);

  useEffect(() => {
    if (!api) return;
    dockRef.current = api;
    const d = api.onDidLayoutChange(() => {
      if (laidOut.current) localStorage.setItem(layoutKey(project.id), JSON.stringify(api.toJSON()));
    });
    return () => {
      if (dockRef.current === api) dockRef.current = null;
      try {
        d.dispose();
      } catch {
        /* the dock went first */
      }
    };
  }, [api]);

  return (
    <DockviewReact
      components={components}
      onReady={(e: DockviewReadyEvent) => setApi(e.api)}
      theme={theme}
      defaultRenderer="always"
      watermarkComponent={() => <p className="panel-note">{project.parametric ? "Building the first version" : "Open a view from Views"}</p>}
    />
  );
}
