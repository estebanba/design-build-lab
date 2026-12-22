import { useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { HelpEntry } from "../../core/types";
import { HelpModal } from "./HelpModal";

/** Wraps a value with an explanation: hover or focus shows a short tooltip with "More…", which opens the
 * modal; a click on the value opens it directly. The tooltip stays while the pointer is over it. */
export function HelpTip({ entry, children }: { entry: HelpEntry | undefined; children: ReactNode }) {
  const [tip, setTip] = useState(false);
  const [modal, setModal] = useState(false);
  const timer = useRef(0);
  const target = useRef<HTMLButtonElement>(null);
  const tipId = useId();
  // focus given back after the modal closes must not reopen the tooltip (it covered the tab bar: review B1)
  const returning = useRef(false);
  if (!entry) return <>{children}</>;
  const show = () => {
    window.clearTimeout(timer.current);
    if (modal) return; // never behind an open modal
    timer.current = window.setTimeout(() => setTip(true), 250);
  };
  const hide = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setTip(false), 200);
  };
  return (
    <div className="help-anchor" onPointerEnter={show} onPointerLeave={hide} onFocus={() => (returning.current ? (returning.current = false) : show())} onBlur={hide}
      onKeyDown={(e) => {
        if (e.key === "Escape" && tip) {
          e.preventDefault(); // dismisses the tooltip only (WCAG 1.4.13), the selection stays
          window.clearTimeout(timer.current);
          setTip(false);
        }
      }}>
      <button ref={target} className="help-target" onClick={() => { setTip(false); setModal(true); }} aria-haspopup="dialog" aria-describedby={tip ? tipId : undefined}>
        {children}
      </button>
      {tip && (
        <div className="help-tip" role="tooltip" id={tipId} onPointerEnter={show} onPointerLeave={hide}>
          <p>{entry.short}</p>
          <button className="link-button" onClick={() => { setTip(false); setModal(true); }}>More…</button>
        </div>
      )}
      {modal && createPortal(<HelpModal entry={entry} onClose={() => { setModal(false); returning.current = true; requestAnimationFrame(() => target.current?.focus()); }} />, document.body)}
    </div>
  );
}
