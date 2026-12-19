import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "../store";

/** Every element of the model by class, like a project browser. Click selects, Shift adds; a class
 * heading selects the whole class. */
export function ElementsPanel() {
  const { elements, selection, select, setHover } = useStore();
  const [q, setQ] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const sel = new Set(selection);
  const groups = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const m = new Map<string, typeof elements>();
    for (const e of elements) {
      const hay = `${e.name} ${e.ifc_class} ${e.tag ?? ""}`.toLowerCase();
      if (words.some((w) => !hay.includes(w))) continue;
      const g = m.get(e.ifc_class);
      if (g) g.push(e);
      else m.set(e.ifc_class, [e]);
    }
    return [...m].sort(([a], [b]) => a.localeCompare(b));
  }, [elements, q]);

  useEffect(() => {
    if (selection.length !== 1) return;
    list.current?.querySelector(`[data-id="${CSS.escape(selection[0])}"]`)?.scrollIntoView({ block: "nearest" });
  }, [selection]);

  if (!elements.length) return <p className="panel-note">No elements yet</p>;
  return (
    <div className="elements">
      <input className="search" type="search" placeholder="Filter" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter the elements" />
      <div className="panel-scroll" ref={list}>
        {groups.map(([cls, els]) => (
          <section key={cls}>
            <button className="group-head" onClick={(e) => select(els.map((x) => x.guid), e.shiftKey || e.metaKey)}>
              {cls} <span className="muted">{els.length}</span>
            </button>
            <ul>
              {els.map((e) => (
                <li key={e.guid}>
                  <button
                    data-id={e.guid}
                    className={sel.has(e.guid) ? "sel" : undefined}
                    onClick={(ev) => select([e.guid], ev.shiftKey || ev.metaKey || ev.ctrlKey)}
                    onPointerEnter={() => setHover(e.guid)}
                    onPointerLeave={() => setHover(null)}
                  >
                    {e.name}
                    {e.tag && <span className="muted"> {e.tag}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
