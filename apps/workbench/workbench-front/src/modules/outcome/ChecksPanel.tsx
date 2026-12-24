import { useBuild } from "../build/state";
import { useOutcome } from "../analysis/source";
import { useProject } from "../project/state";
import { TableView } from "../views/sheets/TableView";

/** The structural checks of the build, the lab's model check, and the assumptions behind them. */
export function ChecksPanel() {
  const { result } = useBuild();
  const { project } = useProject();
  const { checks, state, error } = useOutcome();
  if (!project?.parametric) {
    // a model project: its analysis's checks, read from the model
    if (state !== "ready") return <p className={`panel-note${state === "error" ? " error" : ""}`}>{state === "error" ? error : "Reading the model…"}</p>;
    return (
      <div className="panel-scroll checks">
        {checks.map((t) => (
          <section key={t.id}>
            <h2>{t.title}</h2>
            <TableView table={t} />
          </section>
        ))}
      </div>
    );
  }
  if (!result) return <p className="panel-note">Building…</p>;
  const c = result.check;
  return (
    <div className="panel-scroll checks">
      {result.checks.map((t) => (
        <section key={t.id}>
          <h2>{t.title}</h2>
          <TableView table={t} />
        </section>
      ))}
      <section>
        <h2>Model</h2>
        <p>
          <span className={`dot ${c.ok ? "ok" : "bad"}`} aria-hidden />
          {c.schema}: {c.issues === 1 ? "1 validation issue" : `${c.issues} validation issues`}, {c.triangulated === 1 ? "1 element" : `${c.triangulated} elements`} triangulated, {c.failed} failed
          {c.ok ? " (passes the lab's check)" : ""}.
        </p>
        {c.messages.length > 0 && <ul>{c.messages.map((m, i) => <li key={i}>{m}</li>)}</ul>}
      </section>
      {result.notes.length > 0 && (
        <section>
          <h2>Assumptions to confirm</h2>
          <ol>{result.notes.map((n, i) => <li key={i}>{n}</li>)}</ol>
        </section>
      )}
    </div>
  );
}
