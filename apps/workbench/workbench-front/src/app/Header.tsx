import { memo } from "react";
import { useBuild } from "../modules/build/state";
import { useProject } from "../modules/project/state";
import { HelpTip } from "../modules/help/HelpTip";
import { summaryValue } from "../core/format";
import { useOutcome } from "../modules/analysis/source";

/** The project's name and what it is; on the right the build's summary. A thin red line runs while it builds. */
export const Header = memo(function Header() {
  const { project } = useProject();
  const { result, building } = useBuild();
  const { summary } = useOutcome();
  return (
    <header className="header">
      <div className={`loading-line${building ? " on" : ""}`} aria-hidden />
      <div className="header-text">
        <h1>{project?.title ?? "workbench"}</h1>
        {project?.subtitle && <p>{project.subtitle}</p>}
      </div>
      {summary.length > 0 && (
        <div className="summary" role="list" aria-label={project?.parametric ? "Summary of the build" : "Summary of the model's analysis"}>
          {summary.map((s, i) => (
            <div key={i} role="listitem" className={s.ok === false ? "fails" : undefined}>
              <HelpTip entry={s.help ? result?.help?.[s.help] : undefined}>
                <span className="sum-label">{s.label}{s.help && result?.help?.[s.help] && <span className="help-mark" aria-hidden>?</span>}</span>
                <span className="sum-value">
                  {s.ok !== undefined && <span className={`dot ${s.ok ? "ok" : "bad"}`} aria-hidden />}
                  {summaryValue(s)}
                </span>
              </HelpTip>
            </div>
          ))}
        </div>
      )}
    </header>
  );
});
