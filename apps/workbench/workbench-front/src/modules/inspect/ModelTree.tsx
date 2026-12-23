import { memo, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { useBuild } from "../build/state";
import { useModel } from "../model/state";
import { useProject } from "../project/state";
import { ChevronDownIcon } from "../../ui/icons";
import type { Element } from "../../core/types";

/** Classes with more elements than this start closed, so a building's 500 walls don't bury the rest. */
const OPEN_UP_TO = 50;

type Group = { key: string; cls: string; els: Element[] };
type Branch = { id: string | null; title: string; groups: Group[]; count: number };

/** The model as a tree, like a project browser: sub-project (when the project has them, with a switch to show
 * or hide it in 3D and the drawings), then IFC class, then element. A click selects (Shift adds); a sub-project
 * or class name selects all of it. Filter by name, class or tag. */
export const ModelTree = memo(function ModelTree() {
  const { elements, selection, select, setHover, modelUrl, load, hiddenParts, togglePart } = useModel();
  const { project } = useProject();
  const { result } = useBuild();
  const [q, setQ] = useState("");
  const [toggled, setToggled] = useState<Set<string>>(new Set()); // keys whose default open state was flipped
  const list = useRef<HTMLDivElement>(null);
  const sel = new Set(selection);
  const parts = useMemo(() => result?.parts ?? [], [result]); // a new [] each render would rebuild the tree

  const branches = useMemo((): Branch[] => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = elements.filter((e) => !words.some((w) => !`${e.name} ${e.ifc_class} ${e.tag ?? ""}`.toLowerCase().includes(w)));
    const byClass = (els: Element[], prefix: string): Group[] => {
      const m = new Map<string, Element[]>();
      for (const e of els) (m.get(e.ifc_class) ?? m.set(e.ifc_class, []).get(e.ifc_class)!).push(e);
      return [...m].sort(([a], [b]) => a.localeCompare(b)).map(([cls, g]) => ({ key: `${prefix}/${cls}`, cls, els: g }));
    };
    if (!parts.length) return [{ id: null, title: "", groups: byClass(shown, ""), count: shown.length }];
    const known = new Set(parts.map((p) => p.id));
    const out: Branch[] = parts.map((p) => {
      const els = shown.filter((e) => e.part === p.id);
      return { id: p.id, title: p.title, groups: byClass(els, p.id), count: els.length };
    });
    const rest = shown.filter((e) => !e.part || !known.has(e.part));
    if (rest.length) out.push({ id: "", title: "Other", groups: byClass(rest, "-"), count: rest.length });
    return out;
  }, [elements, parts, q]);

  const filtering = q.trim() !== "";
  const isOpen = (key: string, byDefault: boolean) => filtering || (toggled.has(key) ? !byDefault : byDefault);
  const flip = (key: string) => setToggled((t) => {
    const n = new Set(t);
    if (n.has(key)) n.delete(key);
    else n.add(key);
    return n;
  });

  // one element selected elsewhere: open its branch and class, then scroll the list (only the list: scrollIntoView
  // would scroll every ancestor, the whole frame included)
  const reveal = useEffectEvent(() => {
    if (selection.length !== 1) return;
    const e = elements.find((x) => x.guid === selection[0]);
    if (!e) return;
    const prefix = parts.length ? (e.part ?? "-") : "";
    const keys = [`${prefix}/${e.ifc_class}`, parts.length ? `part:${prefix}` : ""].filter(Boolean);
    setToggled((t) => {
      const n = new Set(t);
      for (const k of keys) {
        const group = branches.flatMap((b) => b.groups).find((g) => g.key === k);
        const byDefault = k.startsWith("part:") ? true : (group?.els.length ?? 0) <= OPEN_UP_TO;
        if (byDefault) n.delete(k);
        else n.add(k);
      }
      return n;
    });
    requestAnimationFrame(() => {
      const box = list.current;
      const el = box?.querySelector<HTMLElement>(`[data-id="${CSS.escape(selection[0])}"]`);
      if (!box || !el) return;
      const top = el.offsetTop; // the list is the offset parent (position: relative)
      if (top < box.scrollTop) box.scrollTop = top - 24;
      else if (top + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = top + el.offsetHeight - box.clientHeight + 8;
    });
  });
  useEffect(() => reveal(), [selection]);

  if (!elements.length) {
    const done = project?.parametric ? !!result : load.state === "ready";
    if (load.state === "error" && !project?.parametric) return <p className="panel-note error">The model did not load: {load.error}</p>;
    return <p className="panel-note">{done ? "This build has no elements" : modelUrl || project?.parametric ? "Loading the elements…" : "This project has no model yet"}</p>;
  }

  const classes = (groups: Group[], depth: number) => groups.map((g) => {
    const open = isOpen(g.key, g.els.length <= OPEN_UP_TO);
    return (
      <section key={g.key} className={`tree-class depth-${depth}`}>
        <div className="tree-row">
          <button className="tree-caret" aria-expanded={open} aria-label={`${open ? "Close" : "Open"} ${g.cls}`} onClick={() => flip(g.key)}>
            <span className={`caret${open ? " open" : ""}`}><ChevronDownIcon size={12} /></span>
          </button>
          <button className="group-head" onClick={(e) => select(g.els.map((x) => x.guid), e.shiftKey || e.metaKey)} title={`Select every ${g.cls}`}>
            {g.cls} <span className="muted">{g.els.length}</span>
          </button>
        </div>
        {open && (
          <ul>
            {g.els.map((e) => (
              <li key={e.guid}>
                <button
                  data-id={e.guid}
                  className={sel.has(e.guid) ? "sel" : undefined}
                  aria-pressed={sel.has(e.guid)}
                  title={e.tag ? `${e.name} · ${e.tag}` : e.name}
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
        )}
      </section>
    );
  });

  const empty = branches.every((b) => !b.count);
  return (
    <div className="elements">
      <input className="search" type="search" name="filter" autoComplete="off" spellCheck={false} placeholder="Filter, e.g. shelf…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter the elements" />
      <div className="panel-scroll elements-list" ref={list}>
        {empty && <p className="panel-note">Nothing matches “{q.trim()}”.</p>}
        {branches.map((b) =>
          b.id === null ? (
            <div key="all">{classes(b.groups, 0)}</div>
          ) : !b.count && filtering ? null : (() => {
            const key = `part:${b.id || "-"}`;
            const open = isOpen(key, true);
            const shown = !hiddenParts.includes(b.id);
            const ids = b.groups.flatMap((g) => g.els.map((e) => e.guid));
            return (
              <section key={key} className="tree-part">
                <div className="tree-row">
                  <button className="tree-caret" aria-expanded={open} aria-label={`${open ? "Close" : "Open"} ${b.title}`} onClick={() => flip(key)}>
                    <span className={`caret${open ? " open" : ""}`}><ChevronDownIcon size={12} /></span>
                  </button>
                  <button className={`part-name${shown ? "" : " off"}`} onClick={(e) => select(ids, e.shiftKey || e.metaKey)} title={`Select all of ${b.title}`}>
                    {b.title}
                  </button>
                  <span className="section-count">{b.count}</span>
                  {b.id && (
                    <label className="part-toggle" title={shown ? "Hide in 3D and drawings" : "Show in 3D and drawings"}>
                      <input type="checkbox" checked={shown} onChange={() => togglePart(b.id!)} aria-label={`Show ${b.title} in 3D and drawings`} />
                    </label>
                  )}
                </div>
                {open && classes(b.groups, 1)}
              </section>
            );
          })(),
        )}
      </div>
    </div>
  );
});
