import type { IDockviewPanelProps } from "dockview-react";
import { useStore } from "../store";
import { TableView } from "./TableView";

export function TablePanel({ params }: IDockviewPanelProps<{ id: string }>) {
  const { result } = useStore();
  const table = result?.tables.find((t) => t.id === params.id);
  if (!table) return <p className="panel-note">{result ? "This build has no such table" : "Building…"}</p>;
  return (
    <div className="panel-scroll">
      <TableView table={table} />
    </div>
  );
}
