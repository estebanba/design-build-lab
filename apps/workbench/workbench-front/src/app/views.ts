import type { FunctionComponent } from "react";
import type { IDockviewPanelProps } from "dockview-react";
import type { BuildResult, Project, ViewDef, ViewKind } from "../core/types";
import { compareView } from "../modules/compare/view";
import { outcomeView } from "../modules/outcome/view";
import { drawingView } from "../modules/views/drawings/view";
import { imageView } from "../modules/views/images/view";
import { sheetView } from "../modules/views/sheets/view";
import { viewerView } from "../modules/views/viewer3d/view";

/** A kind of view the workspace can hold. Each view module declares its own (a `view.ts` next to its panel);
 * the workspace, the default layout and the Views menu read this list and nothing else. */
export interface ViewModule {
  kind: ViewKind;
  component: FunctionComponent<IDockviewPanelProps<any>>;
  icon: FunctionComponent<{ size?: number }>;
  /** the views of this kind a project offers, in order */
  views: (project: Project, result: BuildResult | null) => ViewDef[];
}

/** In the order the Views menu lists them. */
export const VIEW_MODULES: ViewModule[] = [viewerView, drawingView, sheetView, outcomeView, compareView, imageView];

export const viewComponents = Object.fromEntries(VIEW_MODULES.map((m) => [m.kind, m.component]));
export const viewIcon = (kind: ViewKind) => VIEW_MODULES.find((m) => m.kind === kind)!.icon;

/** The views a project offers in the workspace. */
export function viewsFor(project: Project | null, result: BuildResult | null): ViewDef[] {
  return project ? VIEW_MODULES.flatMap((m) => m.views(project, result)) : [];
}
