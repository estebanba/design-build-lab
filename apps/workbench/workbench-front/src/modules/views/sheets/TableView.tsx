import { memo, useMemo } from "react";
import { useModel } from "../../model/state";
import type { Cell, Table } from "../../../core/types";

const num = new Intl.NumberFormat("en", { maximumFractionDigits: 2, useGrouping: false }) // mm read better as 1650;

function CellText({ v, link }: { v: Cell; link?: string | null }) {
  if (v === null || v === "") return <span className="muted">–</span>;
  if (typeof v === "boolean")
    return (
      <span className={v ? "pass" : "fail"}>
        <span className={`dot ${v ? "ok" : "bad"}`} aria-hidden />
        {v ? "passes" : "fails"}
      </span>
    );
  const text = typeof v === "number" ? num.format(v) : v;
  return link ? <a href={link} target="_blank" rel="noreferrer noopener">{text}</a> : <>{text}</>;
}

type Row = Table["rows"][number];

/** One row; memoized, so a selection re-renders only the rows whose mark changes. */
const TableRow = memo(function TableRow({ r, marked, numeric, linkCol, select }: {
  r: Row; marked: boolean; numeric: boolean[]; linkCol: number; select: (ids: string[], additive?: boolean) => void;
}) {
  return (
    <tr
      className={`${marked ? "sel" : ""}${r.ids.length ? " pickable" : ""}${r.ok === false ? " failing" : ""}`}
      onClick={(e) => {
        if ((e.target as Element).closest("a")) return;
        if (r.ids.length) select(r.ids, e.shiftKey || e.metaKey || e.ctrlKey);
      }}
      // rows that stand for elements are reachable with Tab; Enter or Space selects (Shift adds)
      tabIndex={r.ids.length ? 0 : undefined}
      aria-selected={r.ids.length ? marked : undefined}
      onKeyDown={(e) => {
        if (!r.ids.length || (e.key !== "Enter" && e.key !== " ") || (e.target as Element).closest("a")) return;
        e.preventDefault();
        select(r.ids, e.shiftKey || e.metaKey || e.ctrlKey);
      }}
      title={r.ids.length ? `${r.ids.length} element${r.ids.length > 1 ? "s" : ""}: click or Enter to select` : undefined}
    >
      {r.cells.map((c, ci) => (
        <td key={ci} className={numeric[ci] ? "num" : undefined}>
          <CellText v={c} link={ci === linkCol ? r.link : null} />
        </td>
      ))}
    </tr>
  );
});

/** A table from the build. Rows stand for elements (ids): click selects them (Shift adds), and rows of
 * selected elements are marked. Numbers right-aligned, units in the header. */
export function TableView({ table, caption }: { table: Table; caption?: boolean }) {
  const { selection, select } = useModel();
  const sel = new Set(selection);
  const numeric = useMemo(() => table.columns.map((_, i) => table.rows.some((r) => typeof r.cells[i] === "number")), [table]);
  const linkCol = table.columns.findIndex((c) => c === "Where");
  return (
    <div className="table-frame">
      <table className="data">
        {caption && <caption>{table.title}</caption>}
        <thead>
          <tr>
            {table.columns.map((c, i) => (
              <th key={i} className={numeric[i] ? "num" : undefined} scope="col">
                {c}
                {table.units?.[i] ? <span className="th-unit"> {table.units[i]}</span> : null}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.length === 0 && (
            <tr><td className="empty" colSpan={Math.max(1, table.columns.length)}>No rows in this build</td></tr>
          )}
          {table.rows.map((r, ri) => (
            <TableRow key={ri} r={r} marked={r.ids.length > 0 && r.ids.some((id) => sel.has(id))} numeric={numeric} linkCol={linkCol} select={select} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
