import { useEffect, useRef } from "react";
import type { HelpEntry } from "../types";
import { Storyboard } from "./Storyboard";
import { CloseIcon } from "./icons";

/** The extended explanation of one summary value: a 3D diagram of the mechanism, what it is, how it is worked
 * out, why it matters, and this build's numbers. Escape or the × closes it. */
export function HelpModal({ entry, onClose }: { entry: HelpEntry; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    const onCancel = (e: Event) => {
      e.preventDefault();
      onClose();
    };
    d.addEventListener("cancel", onCancel);
    return () => d.removeEventListener("cancel", onCancel);
  }, [onClose]);
  return (
    <dialog ref={ref} className="help-modal" aria-labelledby="help-title" onClick={(e) => e.target === ref.current && onClose()}>
      <div className="help-inner">
        <header className="help-head">
          <h2 id="help-title">{entry.title}</h2>
          <button className="icon-button" onClick={onClose} aria-label="Close" data-tip="Close (Esc)">
            <CloseIcon />
          </button>
        </header>
        <p className="help-short">{entry.short}</p>
        <Storyboard data={entry.diagram} />
        <div className="help-body">
          <div className="help-text">
            {entry.sections.map((s) => (
              <section key={s.heading}>
                <h3>{s.heading}</h3>
                {s.body.map((p, i) => <p key={i}>{p}</p>)}
              </section>
            ))}
          </div>
          <aside className="help-numbers">
            {entry.words && entry.words.length > 0 && (
              <>
                <h3>Words</h3>
                <dl className="words">
                  {entry.words.map(([w, m]) => (
                    <div key={w}><dt>{w}</dt><dd>{m}</dd></div>
                  ))}
                </dl>
              </>
            )}
            {entry.rows.length > 0 && (
              <>
              <h3>In this build</h3>
              <table className="kv">
                <tbody>
                  {entry.rows.map(([k, v, ok]) => (
                    <tr key={k}>
                      <th scope="row">{k}</th>
                      <td>
                        {ok !== null && <span className={`dot ${ok ? "ok" : "bad"}`} aria-hidden />}
                        {v}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="muted">These follow the inputs: change one and open this again.</p>
              </>
            )}
          </aside>
        </div>
      </div>
    </dialog>
  );
}
