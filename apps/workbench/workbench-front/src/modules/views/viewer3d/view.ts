import type { ViewModule } from "../../../app/views";
import { ModelIcon } from "../../../ui/icons";
import { ViewerPanel } from "./ViewerPanel";

/** Every project has the 3D view. */
export const viewerView: ViewModule = {
  kind: "viewer", component: ViewerPanel, icon: ModelIcon,
  views: () => [{ id: "viewer", title: "3D", component: "viewer" }],
};
