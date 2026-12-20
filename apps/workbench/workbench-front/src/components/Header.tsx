import { useStore } from "../store";
import { HelpTip } from "./HelpTip";

/** The project's name and what it is; on the right the build's summary. A thin red line runs while it builds. */
export function Header() {
  const { project, result, building } = useStore();
  return (
    <header className="header">
      <div className={`loading-line${building ? " on" : ""}`} aria-hidden />
      <div className="header-text">
        <h1>{project?.title ?? "workbench"}</h1>
        {project?.subtitle && <p>{project.subtitle}</p>}
      </div>
      {project?.parametric && result && (
        <div className="summary" role="list" aria-label="Summary of the build">
          {result.summary.map((s) => (
            <div key={s.label} role="listitem" className={s.ok === false ? "fails" : undefined}>
              <HelpTip entry={s.help ? result.help?.[s.help] : undefined}>
                <span className="sum-label">{s.label}{s.help && result.help?.[s.help] && <span className="help-mark" aria-hidden>?</span>}</span>
                <span className="sum-value">
                  {s.ok !== undefined && <span className={`dot ${s.ok ? "ok" : "bad"}`} aria-hidden />}
                  {s.value}
                </span>
              </HelpTip>
            </div>
          ))}
        </div>
      )}
    </header>
  );
}
