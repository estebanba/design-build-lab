import { createElement, lazy, Suspense } from "react";
import type { ViewModule } from "../../../app/views";
import { ModelIcon } from "../../../ui/icons";

// three.js comes with the 3D view, in its own chunk (review E 2.9)
const Panel = lazy(() => import("./ViewerPanel").then((m) => ({ default: m.ViewerPanel })));
const ViewerPanel = () => createElement(Suspense, { fallback: createElement("p", { className: "viewer-note" }, "Loading the 3D view…") }, createElement(Panel));

/** Every project has the 3D view. */
export const viewerView: ViewModule = {
  kind: "viewer", component: ViewerPanel, icon: ModelIcon,
  views: () => [{ id: "viewer", title: "3D", component: "viewer" }],
};
