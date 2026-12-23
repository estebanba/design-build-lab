import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { ChevronDownIcon } from "./icons";

/** A toolbar button that opens a menu, with the menu-button pattern: focus moves into the menu, arrows move,
 * Home and End jump, Escape closes and gives focus back, a click outside closes. `children` gets a close
 * function, so an item can close the menu after acting. */
export function MenuButton({ label, icon, extra, children, onOpen }: {
  label: string; icon?: ReactNode; extra?: ReactNode; children: (close: (focusTrigger?: boolean) => void) => ReactNode; onOpen?: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const items = () => [...(wrap.current?.querySelectorAll<HTMLElement>(".menu [role^=menuitem]:not([aria-disabled=true])") ?? [])];
  const close = (focusTrigger = true) => {
    setOpen(false);
    if (focusTrigger) trigger.current?.focus();
  };
  // the parent's callback is a new function each render: read the latest one without re-running the effect
  const notify = useEffectEvent((o: boolean) => onOpen?.(o));
  useEffect(() => {
    notify(open);
    if (!open) return;
    items()[0]?.focus();
    const out = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault(); // closes the menu only, keeps the selection
      close();
    };
    document.addEventListener("pointerdown", out);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", out);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const onKey = (e: React.KeyboardEvent) => {
    const list = items();
    const i = list.indexOf(document.activeElement as HTMLElement);
    const go = (n: number) => { e.preventDefault(); list[(n + list.length) % list.length]?.focus(); };
    if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") go(i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(list.length - 1);
    else if (e.key === "Tab") setOpen(false);
  };
  return (
    <div className="menu-wrap" ref={wrap}>
      <button ref={trigger} className="text-button with-icon" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}
        onKeyDown={(e) => { if (e.key === "ArrowDown" && !open) { e.preventDefault(); setOpen(true); } }}>
        {icon} {label} {extra} <ChevronDownIcon size={14} />
      </button>
      {open && <div className="menu" role="menu" aria-label={label} onKeyDown={onKey}>{children(close)}</div>}
    </div>
  );
}
