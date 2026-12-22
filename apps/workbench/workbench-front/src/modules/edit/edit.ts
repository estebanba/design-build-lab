import type { Axis, Handle, Param } from "../../core/types";

/** A way to drag an element: the input it changes, the axis, and how far the grabbed element moves per unit of
 * the input (the face that moves most: 1 for a move, 1 or -1 for the moving face of a stretch). */
export interface Grip { handle: Handle; axis: Axis; coef: number }

/** The inputs an element can be dragged by, along the axes a view shows (all three in 3D). */
export function gripsOf(handles: Handle[] | undefined, id: string, axes = "xyz"): Grip[] {
  const out: Grip[] = [];
  for (const h of handles ?? []) {
    if (!h.grips.includes(id)) continue;
    for (const e of h.effects) {
      if (e.id !== id || !axes.includes(e.axis)) continue;
      const coef = Math.abs(e.lo) >= Math.abs(e.hi) ? e.lo : e.hi;
      if (coef) out.push({ handle: h, axis: e.axis, coef });
    }
  }
  return out;
}

/** The input's value after dragging its grip `mm` along the axis: snapped to the input's step, kept in range. */
export function dragValue(p: Param | undefined, start: number, mm: number, coef: number): number {
  const step = p?.step || 1;
  let v = Math.round((start + mm / coef) / step) * step;
  v = Number(v.toFixed(6));
  if (p?.min != null) v = Math.max(p.min, v);
  if (p?.max != null) v = Math.min(p.max, v);
  return v;
}

/** How far each element's faces move (mm) when the input changes by `dv`: per element, per axis. */
export function moves(h: Handle, dv: number): Map<string, { axis: Axis; dlo: number; dhi: number }[]> {
  const out = new Map<string, { axis: Axis; dlo: number; dhi: number }[]>();
  for (const e of h.effects) {
    const list = out.get(e.id) ?? [];
    list.push({ axis: e.axis, dlo: e.lo * dv, dhi: e.hi * dv });
    out.set(e.id, list);
  }
  return out;
}

/** Where a point of an interval [l, h] goes when its faces move by dlo and dhi (in between: in proportion). */
export function stretch(p: number, l: number, h: number, dlo: number, dhi: number): number {
  if (h === l) return p + dlo;
  return l + dlo + ((p - l) * (h - l + dhi - dlo)) / (h - l);
}

/** "Underside S2 1650 → 1720 mm" */
export function readout(label: string, from: number, to: number, unit: string): string {
  const f = new Intl.NumberFormat("en", { maximumFractionDigits: 2, useGrouping: false });
  return `${label} ${f.format(from)} → ${f.format(to)}${unit ? `\u00a0${unit}` : ""}`;
}
