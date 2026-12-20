import { useEffect, useState } from "react";
import { useStore, type ElementInfo } from "../store";

const mm = (v: number) => String(Math.round(v * 10) / 10);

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
export function PropertiesPanel() {
  const { selection, elements, select, modelInfo } = useStore();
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
            {picked.slice(0, 200).map((e) => (
              <tr key={e.guid}>
                <th scope="row"><button className="link-button" onClick={() => select([e.guid])}>{e.name}</button></th>
                <td className="muted">{e.ifc_class}</td>
              </tr>
            ))}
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
      <h3>{one?.name ?? info?.["IFC attributes"]?.Name ?? selection[0]}</h3>
      {one && (
        <KV title="Element" rows={[
          ["Class", one.ifc_class],
          ["Tag", one.tag ?? ""],
          ["Material", one.material ?? ""],
          ["Size", shape && one.shapes!.length === 1 ? `${shape.size.map(mm).join(" × ")} mm` : ""],
          ["At", shape ? `x ${mm(shape.min[0])}, y ${mm(shape.min[1])}, z ${mm(shape.min[2])} mm` : ""],
        ]} />
      )}
      {p && (
        <KV title="Product" rows={[
          ["Product", `${p.brand}: ${p.name}`],
          ["Ask for", p.spec],
          ["Where", p.url ? <a href={p.url} target="_blank" rel="noreferrer noopener">{p.supplier}</a> : p.supplier],
          ["Price", `${p.price == null ? "–" : `${p.price.toFixed(2)} EUR per ${p.unit}`} (${p.price_status}, ${p.price_date})`],
        ]} />
      )}
      {info && Object.entries(info).map(([group, props]) => <KV key={group} title={group} rows={Object.entries(props)} />)}
    </div>
  );
}
