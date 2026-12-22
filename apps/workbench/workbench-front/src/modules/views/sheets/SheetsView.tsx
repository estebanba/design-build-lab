import { useEffect, useState } from "react";
import { useBuild } from "../../build/state";
import { useProject } from "../../project/state";
import { read, write } from "../../../core/storage";
import { SheetPicker, splitTitle } from "../../../ui/SheetPicker";
import { TablePanel } from "./TablePanel";

/** One view for every table of the build (cut lists, shopping lists, positions, options), grouped by
 * sub-project. The table shown is kept per project. */
export function SheetsView() {
  const { project } = useProject();
  const { result } = useBuild();
  const key = `workbench.sheet.tables.${project?.id}`;
  const [chosen, setChosen] = useState<string>(() => read(key, ""));
  useEffect(() => setChosen(read(key, "")), [key]);
  const options = (result?.tables ?? []).map((t) => ({ id: t.id, ...splitTitle(t.title, "Tables") }));
  if (!options.length) return <p className="panel-note">{result ? "This build has no tables" : "Building…"}</p>;
  const id = options.some((o) => o.id === chosen) ? chosen : options[0].id;
  return (
    <div className="sheet-view">
      <SheetPicker id="pick-table" label="Table" options={options} value={id} onChange={(v) => { setChosen(v); write(key, v); }} />
      <div className="sheet-body">
        <TablePanel params={{ id }} />
      </div>
    </div>
  );
}
