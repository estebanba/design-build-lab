import type { ViewModule } from "../../../app/views";
import { TableIcon } from "../../../ui/icons";
import { SheetsView } from "./SheetsView";

/** One view for all the build's tables, with a picker. */
export const sheetView: ViewModule = {
  kind: "sheets", component: SheetsView, icon: TableIcon,
  views: (_p, result) => (result?.tables.length ? [{ id: "sheets", title: "Sheets", component: "sheets" }] : []),
};
