import { useEffect, useRef, useState } from "react";
import { DockviewReact, type DockviewApi, type DockviewReadyEvent, type DockviewTheme, type IDockviewPanelProps } from "dockview-react";
import { useStore } from "../store";
import type { BuildResult, Project } from "../types";
import { ChecksPanel } from "../panels/ChecksPanel";
import { DrawingPanel } from "../panels/DrawingPanel";
import { TablePanel } from "../panels/TablePanel";
import { ViewerPanel } from "../panels/ViewerPanel";
import { ImagePanel } from "../panels/ImagePanel";
import { ComparePanel } from "../panels/ComparePanel";
import { MaximizeAction } from "./MaximizeAction";

const components: Record<string, React.FunctionComponent<IDockviewPanelProps<any>>> = {
  viewer: ViewerPanel,
  drawing: DrawingPanel,
  table: TablePanel,
  checks: ChecksPanel,
  image: ImagePanel,
  compare: ComparePanel,
};

/** The views of the tiled workspace. Inputs, Elements and Properties live in the side panels instead. */
export type ViewKind = "viewer" | "drawing" | "table" | "checks" | "image" | "compare";
export interface ViewDef {
  id: string;
  title: string;
  component: ViewKind;
  params?: { id: string; folder?: string; file?: string };
}

/** The views a project offers in the workspace: every project has the 3D view; a parametric one adds its
 * drawings, its tables and Checks. */
export function viewsFor(project: Project | null, result: BuildResult | null): ViewDef[] {
  if (!project) return [];
  const viewer: ViewDef = { id: "viewer", title: "3D", component: "viewer" };
  const images = (project.images ?? []).map((im): ViewDef => ({
    id: `image:${im.folder}/${im.file}`,
    title: `${im.file.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ")} · ${im.file.split(".").pop()!.toUpperCase()}`,
    component: "image",
    params: { id: im.file, folder: im.folder, file: im.file },
  }));
  if (!project.parametric) return [viewer, ...images];
  return [
    viewer,
    ...(result?.drawings ?? []).map((d): ViewDef => ({ id: `drawing:${d.id}`, title: d.title, component: "drawing", params: { id: d.id } })),
    ...(result?.tables ?? []).map((t): ViewDef => ({ id: `table:${t.id}`, title: t.title, component: "table", params: { id: t.id } })),
    { id: "checks", title: "Checks", component: "checks" },
    { id: "compare", title: "Compare", component: "compare" },
    ...images,
  ];
}

const add = (api: DockviewApi, v: ViewDef, position?: Parameters<DockviewApi["addPanel"]>[0]["position"], size?: { initialWidth?: number; initialHeight?: number }) =>
  api.addPanel({ id: v.id, component: v.component, title: v.title, params: v.params, position, ...size });

/** Two tiles to start with: the 3D view, and beside it the drawings, tables and Checks as tabs.
 * Drag a tab to split further; the full-screen button in a tile's tab bar fills the workspace with it. */
export function defaultLayout(api: DockviewApi, views: ViewDef[]) {
  api.clear();
  const [viewer, ...rest] = views;
  const v = add(api, viewer);
  if (rest.length) {
    const width = api.width ? Math.round(api.width * 0.48) : 560;
    const first = add(api, rest[0], { referencePanel: v, direction: "right" }, { initialWidth: width });
    rest.slice(1).forEach((r) => add(api, r, { referencePanel: first, direction: "within" }));
    first.api.setActive();
  }
  v.api.setActive();
}

const LAYOUT_VERSION = 3; // 2: inputs, elements and properties in the side panels; 3: sub-projects and images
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
  return <div className="workspace" id="workspace" tabIndex={-1} aria-label="Workspace">{project && <ProjectDock key={project.id} project={project} />}</div>;
}

function ProjectDock({ project }: { project: Project }) {
  const { result, setDock, buildError } = useStore();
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
    setDock(api);
    const d = api.onDidLayoutChange(() => {
      if (laidOut.current) localStorage.setItem(layoutKey(project.id), JSON.stringify(api.toJSON()));
    });
    return () => {
      setDock(null);
      try {
        d.dispose();
      } catch {
        /* the dock went first */
      }
    };
  }, [api]);

  const onDoubleClick = (e: React.MouseEvent) => {
    if (!api || !(e.target as Element).closest(".dv-tab")) return;
    const g = api.activeGroup;
    if (!g) return;
    if (g.api.isMaximized()) g.api.exitMaximized();
    else g.api.maximize();
  };

  return (
    <div className="dock-host" onDoubleClick={onDoubleClick}>
    <DockviewReact
      components={components}
      onReady={(e: DockviewReadyEvent) => setApi(e.api)}
      theme={theme}
      defaultRenderer="always"
      rightHeaderActionsComponent={MaximizeAction}
      watermarkComponent={() => (
        <p className={`panel-note${buildError && !result ? " error" : ""}`}>
          {!project.parametric ? "Open a view from Views" : buildError && !result ? "The build failed: the reason is at the top of Inputs" : result ? "Open a view from Views" : "Building the first version…"}
        </p>
      )}
    />
    </div>
  );
}
