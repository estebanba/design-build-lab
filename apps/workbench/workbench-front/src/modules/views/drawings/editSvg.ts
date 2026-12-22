import { moves, stretch } from "../../edit/edit";
import type { Preview } from "../../edit/state";

const ATTRS = ["x", "y", "width", "height"] as const;

/** Puts every shape a preview moved back where the drawing has it. */
export function restoreSvg(host: HTMLElement) {
  host.querySelectorAll<SVGRectElement>("rect[data-ox]").forEach((r) => {
    for (const a of ATTRS) r.setAttribute(a, r.dataset[`o${a[0]}`]!);
    for (const a of ATTRS) delete r.dataset[`o${a[0]}`];
  });
  host.querySelectorAll(".previewed").forEach((g) => g.classList.remove("previewed"));
}

/** Shows a drag's preview on a drawing whose sheet shows the project axes `axes` (right, up): each affected
 * element's rectangles move and stretch as the build would move them (svg x is the first axis, svg y runs
 * down the second). Axes the sheet doesn't show are left alone. */
export function previewSvg(host: HTMLElement, p: Preview, axes: string) {
  restoreSvg(host);
  const dv = p.to - p.from;
  if (!dv) return;
  for (const [id, list] of moves(p.handle, dv)) {
    const g = host.querySelector(`[data-id="${CSS.escape(id)}"]`);
    if (!g) continue;
    const rects = [...g.querySelectorAll<SVGRectElement>("rect")];
    if (!rects.length) continue;
    const box = rects.map((r) => ({ x: +r.getAttribute("x")!, y: +r.getAttribute("y")!, w: +r.getAttribute("width")!, h: +r.getAttribute("height")! }));
    const next = box.map((b) => ({ ...b }));
    for (const m of list) {
      if (m.axis === axes[0]) {
        const l = Math.min(...box.map((b) => b.x)), h = Math.max(...box.map((b) => b.x + b.w));
        next.forEach((n, i) => {
          const a = stretch(box[i].x, l, h, m.dlo, m.dhi), b = stretch(box[i].x + box[i].w, l, h, m.dlo, m.dhi);
          n.x = a;
          n.w = b - a;
        });
      } else if (m.axis === axes[1]) {
        // up in the project is down in the svg: work with v = -y
        const l = Math.min(...box.map((b) => -(b.y + b.h))), h = Math.max(...box.map((b) => -b.y));
        next.forEach((n, i) => {
          const lo = stretch(-(box[i].y + box[i].h), l, h, m.dlo, m.dhi), hi = stretch(-box[i].y, l, h, m.dlo, m.dhi);
          n.y = -hi;
          n.h = hi - lo;
        });
      }
    }
    rects.forEach((r, i) => {
      for (const a of ATTRS) r.dataset[`o${a[0]}`] = r.getAttribute(a)!;
      const n = next[i];
      r.setAttribute("x", String(n.x));
      r.setAttribute("y", String(n.y));
      r.setAttribute("width", String(Math.max(0, n.w)));
      r.setAttribute("height", String(Math.max(0, n.h)));
    });
    g.classList.add("previewed");
  }
}
