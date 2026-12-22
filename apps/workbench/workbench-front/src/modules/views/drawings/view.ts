import type { ViewModule } from "../../../app/views";
import { DrawingIcon } from "../../../ui/icons";
import { DrawingsView } from "./DrawingsView";

/** One view for all drawings and saved exports, with a picker; a project with a model always has drawings
 * (cut from the model when it isn't parametric). */
export const drawingView: ViewModule = {
  kind: "drawings", component: DrawingsView, icon: DrawingIcon,
  views: (p, result) => ((result?.drawings.length ?? 0) + (p.images?.length ?? 0) + (p.parametric ? 0 : p.models.length)
    ? [{ id: "drawings", title: "Drawings", component: "drawings" }] : []),
};
