import { memo, useEffect, useRef, useState } from "react";
import { DockviewReact, type DockviewApi, type DockviewReadyEvent, type DockviewTheme, type IDockviewPanelProps } from "dockview-react";
import { useWorkspace } from "./commands";
import { useBuild } from "../modules/build/state";
import { useProject } from "../modules/project/state";
import { defaultLayout, layoutKey } from "./commands";
import type { BuildResult, Project, ViewDef } from "../core/types";
import { ChecksPanel } from "../modules/outcome/ChecksPanel";
import { DrawingPanel } from "../modules/views/drawings/DrawingPanel";
import { TablePanel } from "../modules/views/sheets/TablePanel";
import { ViewerPanel } from "../modules/views/viewer3d/ViewerPanel";
import { ImagePanel } from "../modules/views/images/ImagePanel";
import { ComparePanel } from "../modules/compare/ComparePanel";
import { MaximizeAction } from "../ui/MaximizeAction";

const components: Record<string, React.FunctionComponent<IDockviewPanelProps<any>>> = {
  viewer: ViewerPanel,
  drawing: DrawingPanel,
  table: TablePanel,
  checks: ChecksPanel,
  image: ImagePanel,
  compare: ComparePanel,
};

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

const theme: DockviewTheme = { name: "workbench", className: "dockview-theme-light wb-dock" };

/** The workspace: views as split and tabbed windows, dragged into place; the arrangement is kept per project.
 * The dock and its effects live in ProjectDock, keyed by project, so a switch starts from a clean dock. */
export const Workspace = memo(function Workspace() {
  const { project } = useProject();
  return <div className="workspace" id="workspace" tabIndex={-1} aria-label="Workspace">{project && <ProjectDock key={project.id} project={project} />}</div>;
});

function ProjectDock({ project }: { project: Project }) {
  const { result, buildError } = useBuild();
  const { attach } = useWorkspace();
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
    attach(api);
    const d = api.onDidLayoutChange(() => {
      if (laidOut.current) localStorage.setItem(layoutKey(project.id), JSON.stringify(api.toJSON()));
    });
    return () => {
      attach(null);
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
