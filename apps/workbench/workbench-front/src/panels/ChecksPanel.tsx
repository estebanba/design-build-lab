import { useStore } from "../store";
import { TableView } from "./TableView";

/** The structural checks of the build, the lab's model check, and the assumptions behind them. */
export function ChecksPanel() {
  const { result } = useStore();
  if (!result) return <p className="panel-note">Building</p>;
  const c = result.check;
  return (
    <div className="panel-scroll checks">
      {result.checks.map((t) => (
        <section key={t.id}>
          <h3>{t.title}</h3>
          <TableView table={t} />
        </section>
      ))}
      <section>
        <h3>Model</h3>
        <p>
          <span className={`dot ${c.ok ? "ok" : "bad"}`} aria-hidden />
          {c.schema}: {c.issues} validation issues, {c.triangulated} elements triangulated, {c.failed} failed
          {c.ok ? " (passes the lab's check)" : ""}.
        </p>
        {c.messages.length > 0 && <ul>{c.messages.map((m, i) => <li key={i}>{m}</li>)}</ul>}
      </section>
      {result.notes.length > 0 && (
        <section>
          <h3>Assumptions to confirm</h3>
          <ol>{result.notes.map((n, i) => <li key={i}>{n}</li>)}</ol>
        </section>
      )}
    </div>
  );
}
