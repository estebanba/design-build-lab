import { memo, useEffect, useRef, useState } from "react";
import { DockviewReact, type DockviewApi, type DockviewReadyEvent, type DockviewTheme } from "dockview-react";
import { useWorkspace } from "./commands";
import { useBuild } from "../modules/build/state";
import { useProject } from "../modules/project/state";
import { defaultLayout, layoutKey } from "./commands";
import type { Project } from "../core/types";
import { viewComponents, viewsFor } from "./views";
import { MaximizeAction } from "../ui/MaximizeAction";

// a 6 px gap between the groups shows the darker ground: the tiles read as sheets on a table
/** What the empty workspace says; one component type (an inline one was a new type on every render). */
function Watermark() {
  const { project } = useProject();
  const { result, buildError } = useBuild();
  const failed = !!buildError && !result;
  return (
    <p className={`panel-note${failed ? " error" : ""}`}>
      {!project?.parametric ? "Open a view from Views" : failed ? "The build failed: the reason is at the top of the Design column" : result ? "Open a view from Views" : "Building the first version…"}
    </p>
  );
}

const theme: DockviewTheme = { name: "workbench", className: "dockview-theme-light wb-dock", gap: 6 };

/** The workspace: views as split and tabbed windows, dragged into place; the arrangement is kept per project.
 * The dock and its effects live in ProjectDock, keyed by project, so a switch starts from a clean dock. */
export const Workspace = memo(function Workspace() {
  const { project } = useProject();
  return <div className="workspace" id="workspace" tabIndex={-1} aria-label="Workspace">{project && <ProjectDock key={project.id} project={project} />}</div>;
});

function ProjectDock({ project }: { project: Project }) {
  const { result } = useBuild();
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
  }, [api, result, project]); // project is fixed for this dock (keyed by it)

  // a build that no longer makes a kind of view (no drawings, no tables) closes its tile; a saved layout
  // would otherwise keep showing "no such …" (review L20)
  useEffect(() => {
    if (!api || !laidOut.current || (project.parametric && !result)) return;
    const offered = new Set(viewsFor(project, result).map((v) => v.id));
    for (const panel of [...api.panels]) if (!offered.has(panel.id)) panel.api.close();
  }, [api, result, project]);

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
  }, [api, attach, project.id]);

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
      components={viewComponents}
      onReady={(e: DockviewReadyEvent) => setApi(e.api)}
      theme={theme}
      defaultRenderer="always"
      rightHeaderActionsComponent={MaximizeAction}
      watermarkComponent={Watermark}
    />
    </div>
  );
}
