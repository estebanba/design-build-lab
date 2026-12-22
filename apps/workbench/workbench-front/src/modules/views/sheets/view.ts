import type { ViewModule } from "../../../app/views";
import { TableIcon } from "../../../ui/icons";
import { TablePanel } from "./TablePanel";

/** One view per table the build makes. */
export const sheetView: ViewModule = {
  kind: "table", component: TablePanel, icon: TableIcon,
  views: (_p, result) => (result?.tables ?? []).map((t) => ({ id: `table:${t.id}`, title: t.title, component: "table", params: { id: t.id } })),
};
