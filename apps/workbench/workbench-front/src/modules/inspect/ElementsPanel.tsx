import { memo, useEffect, useMemo, useRef, useState } from "react";
import { useBuild } from "../build/state";
import { useModel } from "../model/state";
import { useProject } from "../project/state";

/** Every element of the model by class, like a project browser. Click selects, Shift adds; a class
 * heading selects the whole class. */
export const ElementsPanel = memo(function ElementsPanel() {
  const { elements, selection, select, setHover, modelUrl, load } = useModel();
  const { project } = useProject();
  const { result } = useBuild();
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
    // scroll the list only: scrollIntoView also scrolls every ancestor, the whole frame included
    const box = list.current;
    const el = box?.querySelector<HTMLElement>(`[data-id="${CSS.escape(selection[0])}"]`);
    if (!box || !el) return;
    const top = el.offsetTop; // the list is the offset parent (position: relative)
    if (top < box.scrollTop) box.scrollTop = top - 24;
    else if (top + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = top + el.offsetHeight - box.clientHeight + 8;
  }, [selection]);

  if (!elements.length) {
    const done = project?.parametric ? !!result : load.state === "ready";
    if (load.state === "error" && !project?.parametric) return <p className="panel-note error">The model did not load: {load.error}</p>;
    return <p className="panel-note">{done ? "This build has no elements" : modelUrl || project?.parametric ? "Loading the elements…" : "This project has no model yet"}</p>;
  }
  return (
    <div className="elements">
      <input className="search" type="search" name="filter" autoComplete="off" spellCheck={false} placeholder="Filter, e.g. shelf…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter the elements" />
      <div className="panel-scroll elements-list" ref={list}>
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
});
