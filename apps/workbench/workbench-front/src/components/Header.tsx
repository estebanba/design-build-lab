import { useStore } from "../store";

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
        <dl className="summary">
          {result.summary.map((s) => (
            <div key={s.label} className={s.ok === false ? "fails" : undefined}>
              <dt>{s.label}</dt>
              <dd>
                {s.ok !== undefined && <span className={`dot ${s.ok ? "ok" : "bad"}`} aria-hidden />}
                {s.value}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </header>
  );
}
