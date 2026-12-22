import { memo, useEffect, useState } from "react";
import { type ElementInfo } from "../../core/types";
import { useModel } from "../model/state";
import { useBuild } from "../build/state";
import { useDesign } from "../design/state";
import { gripsOf } from "../edit/edit";
import { MOD } from "../../core/format";

const mmFmt = new Intl.NumberFormat("en", { maximumFractionDigits: 1, useGrouping: false }); // 1650, as in the drawings
const mm = (v: number) => mmFmt.format(v);
const NB = "\u00a0"; // no line break between a number and its unit
const eur = new Intl.NumberFormat("en", { style: "currency", currency: "EUR" });
const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const date = (s: string) => {
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? s : day.format(d);
};
const SHOWN = 200;

type Rows = [string, React.ReactNode][];

/** A key-value table with its group name as a header row. */
function KV({ title, rows }: { title: string; rows: Rows }) {
  const shown = rows.filter(([, v]) => v !== "" && v != null);
  if (!shown.length) return null;
  return (
    <table className="kv">
      <thead>
        <tr><th colSpan={2} scope="colgroup">{title}</th></tr>
      </thead>
      <tbody>
        {shown.map(([k, v]) => (
          <tr key={k}><th scope="row">{k}</th><td>{v}</td></tr>
        ))}
      </tbody>
    </table>
  );
}

/** What is selected, as key-value tables: one element in full (from the build and from the IFC's
 * property sets), or a count by class for several. */
export const PropertiesPanel = memo(function PropertiesPanel() {
  const { selection, elements, select, modelInfo } = useModel();
  const [info, setInfo] = useState<ElementInfo | null>(null);
  const one = selection.length === 1 ? elements.find((e) => e.guid === selection[0]) : undefined;

  useEffect(() => {
    setInfo(null);
    if (selection.length !== 1 || !modelInfo) return;
    let live = true;
    modelInfo(selection[0]).then((i) => live && setInfo(i), () => live && setInfo(null));
    return () => {
      live = false;
    };
  }, [selection, modelInfo]); // a new model (a rebuild) reads again

  if (!selection.length) return <p className="panel-note">Select an element in the 3D view, a drawing, a table or the element list.</p>;

  if (selection.length > 1) {
    const sel = new Set(selection);
    const picked = elements.filter((e) => sel.has(e.guid));
    const byClass = new Map<string, number>();
    picked.forEach((e) => byClass.set(e.ifc_class, (byClass.get(e.ifc_class) ?? 0) + 1));
    return (
      <div className="props">
        <KV title={`${selection.length} selected`} rows={[...byClass].map(([c, n]) => [c, n])} />
        <table className="kv">
          <thead><tr><th colSpan={2} scope="colgroup">Elements</th></tr></thead>
          <tbody>
            {picked.slice(0, SHOWN).map((e) => (
              <tr key={e.guid}>
                <th scope="row"><button className="link-button" onClick={() => select([e.guid])}>{e.name}</button></th>
                <td className="muted">{e.ifc_class}</td>
              </tr>
            ))}
            {picked.length > SHOWN && (
              <tr><th scope="row" colSpan={2} className="muted">and {picked.length - SHOWN} more (the class counts above include them)</th></tr>
            )}
          </tbody>
        </table>
        <button className="text-button" onClick={() => select([])}>Clear the selection</button>
      </div>
    );
  }

  const shape = one?.shapes?.[0];
  const p = one?.product;
  return (
    <div className="props">
      <h2>{one?.name ?? info?.["IFC attributes"]?.Name ?? selection[0]}</h2>
      {one && (
        <KV title="Element" rows={[
          ["Class", one.ifc_class],
          ["Tag", one.tag ?? ""],
          ["Material", one.material ?? ""],
          ["Size", shape && one.shapes!.length === 1 ? `${shape.size.map(mm).join(" × ")}${NB}mm` : ""],
          ["At", shape ? `x${NB}${mm(shape.min[0])}, y${NB}${mm(shape.min[1])}, z${NB}${mm(shape.min[2])}${NB}mm` : ""],
        ]} />
      )}
      {one && <EditRows id={one.guid} />}
      {p && (
        <KV title="Product" rows={[
          ["Product", p.brand ? `${p.brand}: ${p.name}` : p.name],
          ["Ask for", p.spec],
          ["Where", p.url ? <a href={p.url} target="_blank" rel="noreferrer noopener">{p.supplier}</a> : p.supplier],
          ["Price", `${p.price == null ? "–" : `${eur.format(p.price)} per ${p.unit}`} (${[p.price_status, p.price_date && date(p.price_date)].filter(Boolean).join(", ")})`.replace(" ()", "")],
        ]} />
      )}
      {info && Object.entries(info).map(([group, props]) => <KV key={group} title={group} rows={Object.entries(props)} />)}
    </div>
  );
});

/** What dragging this element changes: shown for an element that stands for an input (lab.workbench.handles). */
function EditRows({ id }: { id: string }) {
  const { result } = useBuild();
  const { values, description } = useDesign();
  const grips = gripsOf(result?.handles, id);
  if (!grips.length) return null;
  const seen = new Set<string>();
  const rows = grips.filter((g) => !seen.has(g.handle.param) && seen.add(g.handle.param)).map((g) => {
    const unit = description?.params.find((x) => x.key === g.handle.param)?.unit ?? "";
    return [g.handle.label, `${mm(Number(values[g.handle.param]))}${unit ? `${NB}${unit}` : ""} · along ${g.axis}`] as [string, string];
  });
  return (
    <>
      <KV title="Drag to change" rows={rows} />
      <p className="field-note">Drag it in the 3D view or a drawing, or press Alt and the arrows in a drawing; {MOD}Z undoes.</p>
    </>
  );
}
