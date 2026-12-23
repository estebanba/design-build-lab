import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDownIcon, CloseIcon } from "./icons";

const readNum = (key: string, fallback: number) => {
  const v = Number(localStorage.getItem(key));
  return Number.isFinite(v) && v > 0 ? v : fallback;
};

/** A side panel outside the tiled workspace: hidden it leaves a thin strip to reopen it, open it can be
 * resized by dragging its inner edge (double-click the edge: back to the default width). Width kept per side. */
export function SidePanel({
  side, title, open, onToggle, icon, children, defaultWidth = 320,
}: {
  side: "left" | "right";
  title: string;
  open: boolean;
  onToggle: () => void;
  icon: ReactNode;
  children: ReactNode;
  defaultWidth?: number;
}) {
  const key = `workbench.side.${side}.width`;
  const [width, setWidth] = useState(() => readNum(key, defaultWidth));
  const drag = useRef<{ x: number; w: number } | null>(null);
  const [resizing, setResizing] = useState(false);
  const MIN = 220, MAX = 640;
  const clamp = (w: number) => Math.max(MIN, Math.min(MAX, w));

  useEffect(() => localStorage.setItem(key, String(Math.round(width))), [key, width]);

  if (!open)
    return (
      <aside className={`side side-${side} closed`} aria-label={title}>
        <button className="side-strip" onClick={onToggle} aria-label={`Show ${title}`} data-tip={`Show ${title}`}>
          {icon}
          <span className="side-strip-label">{title}</span>
        </button>
      </aside>
    );

  const onDown = (e: React.PointerEvent) => {
    drag.current = { x: e.clientX, w: width };
    setResizing(true); // no text selection while dragging
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  // the edge works from the keyboard too: arrows by 16 px (towards the workspace widens), Home and End
  const onKey = (e: React.KeyboardEvent) => {
    const out = side === "left" ? "ArrowRight" : "ArrowLeft";
    const back = side === "left" ? "ArrowLeft" : "ArrowRight";
    const next = e.key === out ? width + 16 : e.key === back ? width - 16 : e.key === "Home" ? MIN : e.key === "End" ? MAX : e.key === "Enter" ? defaultWidth : null;
    if (next == null) return;
    e.preventDefault();
    setWidth(clamp(next));
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.x;
    const w = drag.current.w + (side === "left" ? dx : -dx);
    setWidth(clamp(w));
  };
  const onUp = () => {
    drag.current = null;
    setResizing(false);
  };

  return (
    <aside className={`side side-${side}${resizing ? " resizing" : ""}`} style={{ width }} aria-label={title} id={`side-${side}`}>
      <div className="side-head">
        <span>{title}</span>
        <button className="icon-button small" onClick={onToggle} aria-label={`Hide ${title}`} data-tip={`Hide ${title}`}>
          <CloseIcon size={14} />
        </button>
      </div>
      <div className="side-body">{children}</div>
      <div
        className="side-handle"
        role="separator"
        aria-orientation="vertical"
        aria-label={`Resize ${title}`}
        aria-controls={`side-${side}`}
        aria-valuenow={Math.round(width)}
        aria-valuemin={MIN}
        aria-valuemax={MAX}
        tabIndex={0}
        title="Drag, or arrow keys; double-click or Enter for the default width"
        onKeyDown={onKey}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onDoubleClick={() => setWidth(defaultWidth)}
      />
    </aside>
  );
}

/** A collapsible section of a side panel. Open sections share the height; a closed one is its header. */
export function Section({ id, title, extra, children, grow = true }: { id: string; title: string; extra?: ReactNode; children: ReactNode; grow?: boolean }) {
  const key = `workbench.section.${id}`;
  const [open, setOpen] = useState(() => localStorage.getItem(key) !== "closed");
  return (
    <section className={`side-section${open ? " open" : ""}${grow ? "" : " fixed"}`}>
      <div className="section-head">
        <button className="section-toggle" aria-expanded={open} onClick={() => { localStorage.setItem(key, open ? "closed" : "open"); setOpen(!open); }}>
          <span className={`caret${open ? " open" : ""}`}><ChevronDownIcon size={14} /></span>
          {title}
        </button>
        {extra}
      </div>
      {open && <div className="section-body">{children}</div>}
    </section>
  );
}
