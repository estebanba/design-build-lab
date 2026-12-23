import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useBuild } from "../../build/state";
import { useHover, useModel } from "../../model/state";
import { dragValue, gripsOf, readout, type Grip } from "../../edit/edit";
import { EditReadout, useEdit } from "../../edit/state";
import { useDesign } from "../../design/state";
import { previewSvg, restoreSvg } from "./editSvg";
import { useDrawings } from "./source";

type Box = { x: number; y: number; w: number; h: number };
const parseBox = (s: string | null): Box | null => {
  const v = (s ?? "").split(/[\s,]+/).map(Number);
  return v.length === 4 && v.every(Number.isFinite) ? { x: v[0], y: v[1], w: v[2], h: v[3] } : null;
};
const same = (a: Box | null, b: Box | null) => !!a && !!b && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
const MIN_TEXT = 11; // px on screen: zoomed out, text stays at least this size
const MIN_ROOM_TEXT = 6.5; // px on screen: a room name smaller than this is hidden until you zoom in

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
 * Shapes carry data-id (GlobalId): click selects (Shift adds), and the selection shows here too.
 * Editing: on a sheet that is a view of the model (`axes`), a selected element that stands for an input (a
 * grip, lab.workbench.handles) is dragged to change it, or stepped with Alt and the arrows. */
export function DrawingPanel({ params }: { params: { id: string } }) {
  const { result } = useBuild();
  const { selection, select, setHover, hiddenParts, partOf } = useModel();
  const hover = useHover();
  const { drawings, state } = useDrawings();
  const drawing = drawings.find((d) => d.id === params.id);
  const edit = useEdit();
  const source = `drawing:${params.id}`;
  // what the pointer and key handlers (set up once) need of this render
  const { values, description } = useDesign();
  const now = { handles: result?.handles, axes: drawing?.axes ?? "", selection, svg: drawing?.svg ?? "", values, description };
  const live = useRef(now);
  live.current = now;
  /** the inputs an element can be dragged by here (none on a sheet that isn't a view: a cutting plan) */
  const gripsHere = (id: string) => (live.current.axes ? gripsOf(live.current.handles, id, live.current.axes) : []);
  // the svg a released drag was previewed on: once the rebuilt one is in, the preview is the drawing
  const svgAtCommit = useRef<string | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const orig = useRef<Box | null>(null);
  const view = useRef<Box | null>(null);
  const moved = useRef(false); // zoomed or panned: keep the view on resize and on rebuilds of the same extent
  const handlers = useRef({ select, setHover });
  handlers.current = { select, setHover };
  // keyboard: the focused element of the drawing (index into its [data-id] shapes, in reading order)
  const kfocus = useRef(-1);
  const [spoken, setSpoken] = useState("");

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
      if (!base) return;
      // a room's name is sized to fit its room: shown once it can be read, never enlarged over its neighbours
      if (t.classList.contains("room")) t.style.display = base * px < MIN_ROOM_TEXT ? "none" : "";
      else t.setAttribute("font-size", String(Math.max(base, MIN_TEXT / px)));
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
  const newSheet = useEffectEvent(() => {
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
    showPreview();
  });
  useEffect(() => newSheet(), [drawing?.svg]);

  const showPreview = () => {
    const h = host.current;
    if (!h) return;
    const p = edit.store.get();
    if (p?.committed && svgAtCommit.current === null) svgAtCommit.current = live.current.svg;
    if (!p) svgAtCommit.current = null;
    if (!p || !live.current.axes || (p.committed && svgAtCommit.current !== live.current.svg)) return restoreSvg(h);
    previewSvg(h, p, live.current.axes);
  };
  const onPreview = useEffectEvent(showPreview);
  useEffect(() => edit.store.subscribe(() => onPreview()), [edit.store]);

  const paint = () => {
    const h = host.current;
    if (!h) return;
    const sel = new Set(selection);
    h.querySelectorAll<SVGElement>("[data-id]").forEach((n) => {
      const id = n.getAttribute("data-id")!;
      n.classList.toggle("sel", sel.has(id));
      n.classList.toggle("hov", hover === id);
      n.classList.toggle("part-hidden", hiddenParts.includes(partOf.get(id) ?? ""));
      // a selected grip says how it can be dragged: across (the first axis), up and down, or both
      const g = sel.has(id) ? gripsHere(id) : [];
      const across = g.some((x) => x.axis === live.current.axes[0]), up = g.some((x) => x.axis === live.current.axes[1]);
      n.classList.toggle("grip", g.length > 0);
      n.classList.toggle("grip-ew", across && !up);
      n.classList.toggle("grip-ns", up && !across);
    });
  };
  useEffect(paint, [selection, hover, drawing?.svg, hiddenParts, partOf, result?.handles]);

  /** The shapes a keyboard can step through: shown, and not the room. Reading order: top to bottom, left to right. */
  const shapes = () => {
    const h = host.current;
    if (!h) return [];
    const list = [...h.querySelectorAll<SVGGraphicsElement>("[data-id]:not(.mat-wall):not(.part-hidden)")];
    const at = new Map(list.map((n) => [n, n.getBBox()]));
    return list.sort((a, b) => {
      const p = at.get(a)!, q = at.get(b)!;
      return Math.abs(p.y - q.y) > 20 ? p.y - q.y : p.x - q.x;
    });
  };
  const onKey = (e: React.KeyboardEvent) => {
    const v = view.current;
    const zoom = (f: number) => {
      if (!v) return;
      const cx = v.x + v.w / 2, cy = v.y + v.h / 2;
      view.current = { x: cx - (v.w * f) / 2, y: cy - (v.h * f) / 2, w: v.w * f, h: v.h * f };
      moved.current = true;
      apply();
    };
    if (e.key === "+" || e.key === "=") return e.preventDefault(), zoom(0.8);
    if (e.key === "-" || e.key === "_") return e.preventDefault(), zoom(1.25);
    if (e.key === "0") return e.preventDefault(), fit();
    // Shift and arrows pan by a fifth of the view (the mouse's drag, from the keyboard)
    if (e.shiftKey && v && e.key.startsWith("Arrow")) {
      e.preventDefault();
      const dx = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
      const dy = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
      view.current = { ...v, x: v.x + dx * v.w * 0.2, y: v.y + dy * v.h * 0.2 };
      moved.current = true;
      return apply();
    }
    // Alt and an arrow: the focused (or the one selected) element's input, one step that way
    if (e.altKey && e.key.startsWith("Arrow")) {
      const id = (kfocus.current >= 0 ? host.current?.querySelector(".kfocus")?.getAttribute("data-id") : null)
        ?? (live.current.selection.length === 1 ? live.current.selection[0] : null);
      const along = e.key === "ArrowLeft" || e.key === "ArrowRight" ? live.current.axes[0] : live.current.axes[1];
      const sign = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : -1;
      const g = id ? gripsHere(id).find((x) => x.axis === along) : undefined;
      if (!g) return;
      e.preventDefault();
      const param = live.current.description?.params.find((x) => x.key === g.handle.param);
      const from = Number(live.current.values[g.handle.param]);
      const to = dragValue(param, from, sign * (param?.step || 1) * Math.abs(g.coef), g.coef);
      if (to !== from) {
        edit.nudge(g.handle, to);
        setSpoken(readout(g.handle.label, from, to, param?.unit ?? ""));
      }
      return;
    }
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    const list = shapes();
    if (!list.length) return;
    if (step) {
      e.preventDefault();
      host.current?.querySelector(".kfocus")?.classList.remove("kfocus");
      kfocus.current = (kfocus.current + step + list.length) % list.length;
      const n = list[kfocus.current];
      n.classList.add("kfocus");
      // a shape outside the view is brought into it, keeping the zoom
      const b = n.getBBox(), cur = view.current;
      if (cur && (b.x < cur.x || b.y < cur.y || b.x + b.width > cur.x + cur.w || b.y + b.height > cur.y + cur.h)) {
        view.current = { ...cur, x: b.x + b.width / 2 - cur.w / 2, y: b.y + b.height / 2 - cur.h / 2 };
        moved.current = true;
        apply();
      }
      handlers.current.setHover(n.getAttribute("data-id"));
      setSpoken(n.querySelector("title")?.textContent ?? "");
    } else if ((e.key === "Enter" || e.key === " ") && kfocus.current >= 0) {
      e.preventDefault();
      const n = list[Math.min(kfocus.current, list.length - 1)];
      handlers.current.select([n.getAttribute("data-id")!], e.shiftKey || e.metaKey || e.ctrlKey);
    }
  };

  const applyNow = useEffectEvent(apply);
  const fitNow = useEffectEvent(fit);
  useEffect(() => {
    const h = host.current!;
    const fit = () => fitNow();
    const apply = () => applyNow();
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
    // a drag that started on a selected grip edits its input; anywhere else it pans
    let grab: { grips: Grip[]; at: DOMPoint; x: number; y: number; grip: Grip | null } | null = null;
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const id = (e.target as Element).closest?.("[data-id]")?.getAttribute("data-id");
      const grips = id && live.current.selection.includes(id) ? gripsHere(id) : [];
      const at = toSvg(e);
      if (grips.length && at) {
        grab = { grips, at, x: e.clientX, y: e.clientY, grip: null };
        return;
      }
      drag = { x: e.clientX, y: e.clientY, moved: false };
    };
    const onEditMove = (e: PointerEvent) => {
      const g = grab!;
      const p = toSvg(e);
      if (!p) return;
      const du = p.x - g.at.x, dv = -(p.y - g.at.y); // drawing units are mm; up is -y
      if (!g.grip) {
        if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 4) return;
        // two inputs on one element (a shelf: its height and its depth in a section): the way you pull decides
        const axes = live.current.axes;
        const want = Math.abs(du) >= Math.abs(dv) ? axes[0] : axes[1];
        g.grip = g.grips.find((x) => x.axis === want) ?? g.grips[0];
        h.setPointerCapture(e.pointerId);
        edit.begin(g.grip.handle, source);
        handlers.current.setHover(null);
      }
      const mm = g.grip.axis === live.current.axes[0] ? du : dv;
      const pv = edit.store.get();
      if (pv) edit.update(dragValue(pv.param, pv.from, mm, g.grip.coef));
    };
    const onMove = (e: PointerEvent) => {
      if (grab && e.buttons & 1) return onEditMove(e);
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
      if (grab) {
        const dragged = !!grab.grip;
        grab = null;
        if (h.hasPointerCapture(e.pointerId)) h.releasePointerCapture(e.pointerId);
        if (dragged) return edit.commit();
        drag = { x: e.clientX, y: e.clientY, moved: false }; // no drag: a click, which selects as always
      }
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
    const onEsc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !grab?.grip) return;
      e.preventDefault(); // cancels the drag only
      grab = null;
      edit.cancel();
    };
    window.addEventListener("keydown", onEsc, true);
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
      window.removeEventListener("keydown", onEsc, true);
      h.removeEventListener("wheel", onWheel);
      h.removeEventListener("pointerdown", onDown);
      h.removeEventListener("pointermove", onMove);
      h.removeEventListener("pointerup", onUp);
      h.removeEventListener("pointerleave", onLeave);
      h.removeEventListener("dblclick", fit);
    };
  }, [edit, source]); // the provider's edit (made once) and this panel's sheet id: set up once

  return (
    <div className="drawing">
      <div
        className="drawing-sheet"
        ref={host}
        tabIndex={0}
        role="group"
        aria-roledescription="drawing"
        aria-label={`${drawing?.title ?? "Drawing"}. Arrow keys step through the elements, Enter selects (Shift adds); Shift and arrows pan; plus and minus zoom, 0 fits.${drawing?.axes && result?.handles?.length ? " Alt and arrows change the input of the focused element, where it has one; a selected element can be dragged." : ""}`}
        onKeyDown={onKey}
        onBlur={() => {
          host.current?.querySelector(".kfocus")?.classList.remove("kfocus");
          kfocus.current = -1;
          handlers.current.setHover(null);
        }}
      />
      <span className="sr-only" aria-live="polite">{spoken}</span>
      <EditReadout source={source} />
      <div className="viewer-tools" role="toolbar" aria-label="Drawing">
        <button className="tool text" onClick={fit} title="Fit the drawing (double-click, or 0)">Fit</button>
        <button className="tool text" onClick={() => onKey({ key: "-", preventDefault() {} } as React.KeyboardEvent)} aria-label="Zoom out" title="Zoom out (−)">−</button>
        <button className="tool text" onClick={() => onKey({ key: "+", preventDefault() {} } as React.KeyboardEvent)} aria-label="Zoom in" title="Zoom in (+)">+</button>
      </div>
      {!drawing && <p className="viewer-note">{state === "loading" ? "Building…" : "This drawing isn't there any more"}</p>}
    </div>
  );
}
