import type { ViewModule } from "../../../app/views";
import { DrawingIcon } from "../../../ui/icons";
import { DrawingPanel } from "./DrawingPanel";

/** One view per drawing the build makes. */
export const drawingView: ViewModule = {
  kind: "drawing", component: DrawingPanel, icon: DrawingIcon,
  views: (_p, result) => (result?.drawings ?? []).map((d) => ({ id: `drawing:${d.id}`, title: d.title, component: "drawing", params: { id: d.id } })),
};
