import { memo } from "react";
import { useBuild } from "../build/state";
import { useModel } from "../model/state";

/** The project's sub-projects: show or hide each in the 3D view and the drawings; the name selects all its elements. */
export const PartsPanel = memo(function PartsPanel() {
  const { result } = useBuild();
  const { elements, hiddenParts, togglePart, select } = useModel();
  const parts = result?.parts ?? [];
  if (!parts.length) return null;
  return (
    <ul className="parts">
      {parts.map((p) => {
        const ids = elements.filter((e) => e.part === p.id).map((e) => e.guid);
        const shown = !hiddenParts.includes(p.id);
        return (
          <li key={p.id}>
            <label className="part-toggle" title={shown ? "Hide in 3D and drawings" : "Show in 3D and drawings"}>
              <input type="checkbox" checked={shown} onChange={() => togglePart(p.id)} aria-label={`Show ${p.title} in 3D and drawings`} />
            </label>
            <button className={`part-name${shown ? "" : " off"}`} onClick={(e) => select(ids, e.shiftKey || e.metaKey)} title="Select all its elements">
              {p.title}
            </button>
            <span className="section-count">{ids.length}</span>
          </li>
        );
      })}
    </ul>
  );
});
