import type { IDockviewPanelProps } from "dockview-react";
import { useBuild } from "../../build/state";
import { TableView } from "./TableView";

export function TablePanel({ params }: IDockviewPanelProps<{ id: string }>) {
  const { result } = useBuild();
  const table = result?.tables.find((t) => t.id === params.id);
  if (!table) return <p className="panel-note">{result ? "This build has no such table" : "Building…"}</p>;
  return (
    <div className="panel-scroll">
      <TableView table={table} />
    </div>
  );
}
