import { memo } from "react";
import { useBuild } from "../modules/build/state";
import { useHover, useModel } from "../modules/model/state";
import { useProject } from "../modules/project/state";

/** Bottom line: the build and the lab's model check on the left, what is under the pointer on the right. The
 * selection count lives in the toolbar only (each fact in one place). */
export const StatusBar = memo(function StatusBar() {
  const { project } = useProject();
  const { result, buildError, building } = useBuild();
  const { elements, modelFile } = useModel();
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
                model check {c.schema}: {c.issues === 1 ? "1 issue" : `${c.issues} issues`}, {c.failed ? `${c.failed} of ${c.triangulated + c.failed} not triangulated` : `all ${c.triangulated} triangulated`}
              </span>
            </>
          ) : null
        ) : (
          modelFile && <span>{modelFile} · {elements.length} elements with geometry</span>
        )}
      </span>
      <span className="status-right">
        {hovered && <span>{hovered.name} · {hovered.ifc_class}</span>}
      </span>
    </footer>
  );
});
