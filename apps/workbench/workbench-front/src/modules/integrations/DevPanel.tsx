import { useEffect, useState, useSyncExternalStore } from "react";
import { calls, type CallLog } from "../../core/api";

/** Development only: every back-end call, newest first. Alt+Shift+D opens and closes it. */
export function DevPanel() {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<CallLog | null>(null);
  const list = useSyncExternalStore(calls.subscribe, () => calls.list().length, () => 0);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.shiftKey && e.code === "KeyD") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  if (!open) return null;
  void list;
  const rows = calls.list();
  return (
    <aside className="devpanel" aria-label="Dev Panel">
      <div className="devpanel-head">
        <strong>Dev Panel</strong>
        <span>{rows.length} calls</span>
        <button className="text-button" onClick={() => { calls.clear(); setPicked(null); }}>Clear</button>
        <button className="text-button" onClick={() => setOpen(false)}>Close</button>
      </div>
      <ol className="devpanel-list">
        {rows.map((c, i) => (
          <li key={`${c.at}-${i}`} className={c.status >= 400 || c.status === 0 ? "bad" : undefined}>
            <button onClick={() => setPicked(c)}>
              <span>{new Date(c.at).toLocaleTimeString()}</span>
              <span>{c.status || "–"}</span>
              <span>{c.method} {c.path}</span>
              <span>{c.ms} ms</span>
            </button>
          </li>
        ))}
      </ol>
      {picked && <pre className="devpanel-body">{(() => { try { return JSON.stringify(JSON.parse(picked.body), null, 2).slice(0, 20000); } catch { return picked.body; } })()}</pre>}
    </aside>
  );
}
