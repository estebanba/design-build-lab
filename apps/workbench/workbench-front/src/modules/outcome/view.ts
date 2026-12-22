import type { ViewModule } from "../../app/views";
import { ChecksIcon } from "../../ui/icons";
import { ChecksPanel } from "./ChecksPanel";

/** The build's checks, for parametric projects. */
export const outcomeView: ViewModule = {
  kind: "checks", component: ChecksPanel, icon: ChecksIcon,
  views: (p) => (p.parametric ? [{ id: "checks", title: "Checks", component: "checks" }] : []),
};
