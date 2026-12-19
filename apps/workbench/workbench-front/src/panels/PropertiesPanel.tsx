import { useEffect, useState } from "react";
import { useStore, type ElementInfo } from "../store";

const mm = (v: number) => String(Math.round(v * 10) / 10);

/** What is selected: one element in full (from the build and from the IFC's property sets), or a
 * count by class for several. */
export function PropertiesPanel() {
  const { selection, elements, select, infoRef, modelUrl } = useStore();
  const [info, setInfo] = useState<ElementInfo | null>(null);
  const one = selection.length === 1 ? elements.find((e) => e.guid === selection[0]) : undefined;

  useEffect(() => {
    setInfo(null);
    if (selection.length !== 1 || !infoRef.current) return;
    let live = true;
    infoRef.current(selection[0]).then((i) => live && setInfo(i));
    return () => {
      live = false;
    };
  }, [selection, modelUrl]);

  if (!selection.length) return <p className="panel-note">Select an element in the 3D view, a drawing or a table.</p>;

  if (selection.length > 1) {
    const sel = new Set(selection);
    const picked = elements.filter((e) => sel.has(e.guid));
    const byClass = new Map<string, number>();
    picked.forEach((e) => byClass.set(e.ifc_class, (byClass.get(e.ifc_class) ?? 0) + 1));
    return (
      <div className="panel-scroll props">
        <h3>{selection.length} selected</h3>
        <dl>{[...byClass].map(([c, n]) => <div key={c}><dt>{c}</dt><dd>{n}</dd></div>)}</dl>
        <ul className="pick-list">
          {picked.slice(0, 200).map((e) => (
            <li key={e.guid}><button className="link-button" onClick={() => select([e.guid])}>{e.name}</button></li>
          ))}
        </ul>
        <button className="text-button" onClick={() => select([])}>Clear the selection</button>
      </div>
    );
  }

  const shape = one?.shapes?.[0];
  return (
    <div className="panel-scroll props">
      <h3>{one?.name ?? info?.Element?.Name ?? selection[0]}</h3>
      {one && (
        <dl>
          <div><dt>Class</dt><dd>{one.ifc_class}</dd></div>
          {one.tag && <div><dt>Tag</dt><dd>{one.tag}</dd></div>}
          {one.material && <div><dt>Material</dt><dd>{one.material}</dd></div>}
          {shape && one.shapes!.length === 1 && (
            <div><dt>Size</dt><dd>{shape.size.map(mm).join(" × ")} mm</dd></div>
          )}
          {shape && <div><dt>At</dt><dd>x {mm(shape.min[0])}, y {mm(shape.min[1])}, z {mm(shape.min[2])} mm</dd></div>}
        </dl>
      )}
      {one?.product && (
        <>
          <h4>Product</h4>
          <dl>
            <div><dt>Product</dt><dd>{one.product.brand}: {one.product.name}</dd></div>
            <div><dt>Ask for</dt><dd>{one.product.spec}</dd></div>
            <div><dt>Where</dt><dd>{one.product.url ? <a href={one.product.url} target="_blank" rel="noreferrer noopener">{one.product.supplier}</a> : one.product.supplier}</dd></div>
            <div><dt>Price</dt><dd>{one.product.price == null ? "–" : `${one.product.price.toFixed(2)} EUR per ${one.product.unit}`} ({one.product.price_status}, {one.product.price_date})</dd></div>
          </dl>
        </>
      )}
      {info &&
        Object.entries(info).map(([group, props]) => {
          const rows = Object.entries(props).filter(([, v]) => v !== "");
          if (!rows.length) return null;
          return (
            <section key={group}>
              <h4>{group}</h4>
              <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            </section>
          );
        })}
    </div>
  );
}
