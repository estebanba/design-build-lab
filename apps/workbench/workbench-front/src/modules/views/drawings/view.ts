import type { ViewModule } from "../../../app/views";
import { DrawingIcon } from "../../../ui/icons";
import { DrawingsView } from "./DrawingsView";

/** One view for all drawings and saved exports, with a picker. */
export const drawingView: ViewModule = {
  kind: "drawings", component: DrawingsView, icon: DrawingIcon,
  views: (p, result) => ((result?.drawings.length ?? 0) + (p.images?.length ?? 0) ? [{ id: "drawings", title: "Drawings", component: "drawings" }] : []),
};
