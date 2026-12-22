import type { ViewModule } from "../../app/views";
import { CompareIcon } from "../../ui/icons";
import { ComparePanel } from "./ComparePanel";
import { COMPARE_VIEW } from "./state";

export const compareView: ViewModule = {
  kind: "compare", component: ComparePanel, icon: CompareIcon,
  views: (p) => (p.parametric ? [COMPARE_VIEW] : []),
};
