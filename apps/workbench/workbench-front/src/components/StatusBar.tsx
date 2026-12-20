import { useHover, useStore } from "../store";

/** Bottom line: the build and the lab's model check on the left, what is under the pointer on the right. */
export function StatusBar() {
  const { project, result, buildError, building, elements, selection, modelFile } = useStore();
  const hover = useHover();
  const hovered = hover ? elements.find((e) => e.guid === hover) : null;
  const c = result?.check;
  return (
    <footer className="statusbar">
      <span className="status-left" role="status" aria-live="polite">
        {buildError ? (
          <span className="error" title={buildError}>{buildError}</span>
        ) : project?.parametric ? (
          building && !result ? (
            "Building…"
          ) : result && c ? (
            <>
              <span>build {result.build.slice(0, 8)}</span>
              <span className={c.ok ? undefined : "error"}>
                <span className={`dot ${c.ok ? "ok" : "bad"}`} aria-hidden />
                {c.schema}: {c.issues} issues, {c.triangulated} triangulated, {c.failed} failed (lab.ifc check)
              </span>
            </>
          ) : null
        ) : (
          modelFile && <span>{modelFile} · {elements.length} elements with geometry</span>
        )}
      </span>
      <span className="status-right">
        {hovered && <span>{hovered.name} · {hovered.ifc_class}</span>}
        {selection.length > 0 && <span>{selection.length} selected</span>}
      </span>
    </footer>
  );
}
