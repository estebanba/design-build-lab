import { memo } from "react";
import { useBuild } from "../modules/build/state";
import { useHover, useModel } from "../modules/model/state";
import { useProject } from "../modules/project/state";

/** Bottom line: the build and the lab's model check on the left, what is under the pointer on the right. */
export const StatusBar = memo(function StatusBar() {
  const { project } = useProject();
  const { result, buildError, building } = useBuild();
  const { elements, selection, modelFile } = useModel();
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
});
