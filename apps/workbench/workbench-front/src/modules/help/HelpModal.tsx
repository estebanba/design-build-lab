import { useEffect, useId, useRef } from "react";
import type { HelpEntry } from "../../core/types";
import { Storyboard } from "./Storyboard";
import { CloseIcon } from "../../ui/icons";

/** The extended explanation of one summary value: a 3D diagram of the mechanism, what it is, how it is worked
 * out, why it matters, and this build's numbers. Escape or the × closes it. */
export function HelpModal({ entry, onClose }: { entry: HelpEntry; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const close = useRef(onClose);
  // close the dialog before React removes it: focus outside an open modal is blocked
  close.current = () => {
    if (ref.current?.open) ref.current.close();
    onClose();
  };
  // open once; focus starts on the title, so a screen reader reads it and Tab reaches the ×
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    heading.current?.focus();
    const onCancel = (e: Event) => {
      e.preventDefault();
      close.current();
    };
    d.addEventListener("cancel", onCancel);
    return () => {
      d.removeEventListener("cancel", onCancel);
      if (d.open) d.close(); // the opener then takes focus back (HelpTip)
    };
  }, []);
  return (
    <dialog ref={ref} className="help-modal" aria-labelledby={titleId} onClick={(e) => e.target === ref.current && close.current()}>
      <div className="help-inner">
        <header className="help-head">
          <h2 id={titleId} ref={heading} tabIndex={-1}>{entry.title}</h2>
          <button className="icon-button" onClick={() => close.current()} aria-label="Close" data-tip="Close (Esc)">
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
