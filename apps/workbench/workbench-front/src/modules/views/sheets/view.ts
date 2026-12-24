import type { ViewModule } from "../../../app/views";
import { TableIcon } from "../../../ui/icons";
import { SheetsView } from "./SheetsView";

/** One view for all the build's tables (or a model project's analysis), with a picker. */
export const sheetView: ViewModule = {
  kind: "sheets", component: SheetsView, icon: TableIcon,
  views: (p, result) => (result?.tables.length || p.analysis ? [{ id: "sheets", title: "Sheets", component: "sheets" }] : []),
};
