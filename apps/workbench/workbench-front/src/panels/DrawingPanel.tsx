import { useEffect, useRef } from "react";
import type { IDockviewPanelProps } from "dockview-react";
import { useHover, useStore } from "../store";
import { FitIcon } from "../components/icons";

type Box = { x: number; y: number; w: number; h: number };
const parseBox = (s: string | null): Box | null => {
  const v = (s ?? "").split(/[\s,]+/).map(Number);
  return v.length === 4 && v.every(Number.isFinite) ? { x: v[0], y: v[1], w: v[2], h: v[3] } : null;
};
const same = (a: Box | null, b: Box | null) => !!a && !!b && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
const MIN_TEXT = 11; // px on screen: zoomed out, text stays at least this size

/** What Fit shows. A drawing with room context (wall, floor, ceiling) fits to the build and its labels, not to
 * the whole room, which is mostly empty wall; a drawing without context (a cutting plan) fits to its sheet.
 * Null when the drawing isn't laid out yet (a hidden tab has no boxes). */
function fitBox(s: SVGSVGElement, sheet: Box | null): Box | null {
  const room = !!s.querySelector(".mat-wall, .wall, .floor");
  s.classList.toggle("fit-build", room); // the sheet title is left out (styles.css): the tab names the drawing
  if (!room) return sheet;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  s.querySelectorAll<SVGGraphicsElement>("[data-id]:not(.mat-wall), text.label").forEach((n) => {
    const b = n.getBBox();
    if (!b.width && !b.height) return;
    x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y);
    x1 = Math.max(x1, b.x + b.width); y1 = Math.max(y1, b.y + b.height);
  });
  if (!Number.isFinite(x0)) return null;
  const m = 0.08 * Math.max(x1 - x0, y1 - y0);
  return { x: x0 - m, y: y0 - m, w: x1 - x0 + 2 * m, h: y1 - y0 + 2 * m };
}

/** A 2D drawing from the build (SVG). Wheel zooms at the pointer, drag pans, double-click fits (to the build,
 * see fitBox; refitting as the tile resizes until you zoom or pan). Text never gets smaller than MIN_TEXT.
 * Shapes carry data-id (GlobalId): click selects (Shift adds), and the selection shows here too. */
export function DrawingPanel({ params }: IDockviewPanelProps<{ id: string }>) {
  const { result, selection, select, setHover, hiddenParts, partOf } = useStore();
  const hover = useHover();
  const drawing = result?.drawings.find((d) => d.id === params.id);
  const host = useRef<HTMLDivElement>(null);
  const orig = useRef<Box | null>(null);
  const view = useRef<Box | null>(null);
  const moved = useRef(false); // zoomed or panned: keep the view on resize and on rebuilds of the same extent
  const handlers = useRef({ select, setHover });
  handlers.current = { select, setHover };

  const svgEl = () => host.current?.querySelector("svg") ?? null;
  const apply = () => {
    const s = svgEl();
    const v = view.current;
    const h = host.current;
    if (!s || !v || !h) return;
    s.setAttribute("viewBox", `${v.x} ${v.y} ${v.w} ${v.h}`);
    if (!h.clientWidth || !h.clientHeight) return;
    const px = Math.min(h.clientWidth / v.w, h.clientHeight / v.h); // screen px per drawing unit ("meet")
    s.querySelectorAll<SVGTextElement>("text").forEach((t) => {
      const base = Number(t.dataset.fs ?? (t.dataset.fs = t.getAttribute("font-size") ?? "0"));
      if (base) t.setAttribute("font-size", String(Math.max(base, MIN_TEXT / px)));
    });
  };
  const fit = () => {
    const s = svgEl();
    const b = s && fitBox(s, orig.current);
    moved.current = false;
    if (!b) return; // not laid out yet: the resize observer fits once it is
    view.current = { ...b };
    apply();
  };

  // new drawing text: keep the zoom when the sheet has the same extent (a rebuild that moved little)
  useEffect(() => {
    const h = host.current;
    if (!h) return;
    h.innerHTML = drawing?.svg ?? "";
    const s = svgEl();
    if (!s) return;
    s.removeAttribute("width");
    s.removeAttribute("height");
    s.setAttribute("preserveAspectRatio", "xMidYMid meet");
    const box = parseBox(s.getAttribute("viewBox"));
    const keep = moved.current && same(box, orig.current) && !!view.current;
    orig.current = box;
    if (keep) apply();
    else {
      view.current = box && { ...box };
      fit();
    }
    paint();
  }, [drawing?.svg]);

  const paint = () => {
    const h = host.current;
    if (!h) return;
    const sel = new Set(selection);
    h.querySelectorAll<SVGElement>("[data-id]").forEach((n) => {
      const id = n.getAttribute("data-id")!;
      n.classList.toggle("sel", sel.has(id));
      n.classList.toggle("hov", hover === id);
      n.classList.toggle("part-hidden", hiddenParts.includes(partOf.get(id) ?? ""));
    });
  };
  useEffect(paint, [selection, hover, drawing?.svg, hiddenParts, partOf]);

  useEffect(() => {
    const h = host.current!;
    let drag: { x: number; y: number; moved: boolean } | null = null;
    const toSvg = (e: { clientX: number; clientY: number }) => {
      const s = svgEl();
      const m = s?.getScreenCTM();
      if (!s || !m) return null;
      return new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    };
    const onWheel = (e: WheelEvent) => {
      const v = view.current;
      const p = toSvg(e);
      if (!v || !p) return;
      e.preventDefault();
      const f = Math.exp(e.deltaY * 0.0015);
      view.current = { x: p.x - (p.x - v.x) * f, y: p.y - (p.y - v.y) * f, w: v.w * f, h: v.h * f };
      moved.current = true;
      apply();
    };
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      drag = { x: e.clientX, y: e.clientY, moved: false };
    };
    const onMove = (e: PointerEvent) => {
      if (drag && e.buttons & 1) {
        const dx = e.clientX - drag.x;
        const dy = e.clientY - drag.y;
        if (!drag.moved && Math.hypot(dx, dy) < 4) return;
        if (!drag.moved) h.setPointerCapture(e.pointerId);
        drag.moved = true;
        moved.current = true;
        const m = svgEl()?.getScreenCTM();
        const v = view.current;
        if (!m || !v) return;
        view.current = { ...v, x: v.x - dx / m.a, y: v.y - dy / m.d };
        drag.x = e.clientX;
        drag.y = e.clientY;
        apply();
        return;
      }
      const t = (e.target as Element).closest?.("[data-id]");
      handlers.current.setHover(t ? t.getAttribute("data-id") : null);
    };
    const onUp = (e: PointerEvent) => {
      if (!drag) return;
      const moved = drag.moved;
      drag = null;
      if (h.hasPointerCapture(e.pointerId)) h.releasePointerCapture(e.pointerId);
      if (moved) return;
      const t = (e.target as Element).closest?.("[data-id]");
      const additive = e.shiftKey || e.metaKey || e.ctrlKey;
      if (t) handlers.current.select([t.getAttribute("data-id")!], additive);
      else if (!additive) handlers.current.select([]);
    };
    const onLeave = () => handlers.current.setHover(null);
    h.addEventListener("wheel", onWheel, { passive: false });
    h.addEventListener("pointerdown", onDown);
    h.addEventListener("pointermove", onMove);
    h.addEventListener("pointerup", onUp);
    h.addEventListener("pointerleave", onLeave);
    h.addEventListener("dblclick", fit);
    // a tile resized, or a hidden tab shown for the first time: fit again, unless the view was moved
    const ro = new ResizeObserver(() => (moved.current ? apply() : fit()));
    ro.observe(h);
    return () => {
      ro.disconnect();
      h.removeEventListener("wheel", onWheel);
      h.removeEventListener("pointerdown", onDown);
      h.removeEventListener("pointermove", onMove);
      h.removeEventListener("pointerup", onUp);
      h.removeEventListener("pointerleave", onLeave);
      h.removeEventListener("dblclick", fit);
    };
  }, []);

  return (
    <div className="drawing">
      <div className="drawing-sheet" ref={host} />
      <div className="viewer-tools" role="toolbar" aria-label="Drawing">
        <button className="tool" onClick={fit} data-tip="Fit (double-click)" aria-label="Fit"><FitIcon /></button>
      </div>
      {!drawing && <p className="viewer-note">{result ? "This build has no such drawing" : "Building…"}</p>}
    </div>
  );
}
