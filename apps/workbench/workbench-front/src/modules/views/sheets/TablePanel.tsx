import { useOutcome } from "../../analysis/source";
import { TableView } from "./TableView";

export function TablePanel({ params }: { params: { id: string } }) {
  const { tables, state } = useOutcome();
  const table = tables.find((t) => t.id === params.id);
  if (!table) return <p className="panel-note">{state === "loading" ? "Building…" : "No such table"}</p>;
  return (
    <div className="panel-scroll">
      <TableView table={table} />
    </div>
  );
}
