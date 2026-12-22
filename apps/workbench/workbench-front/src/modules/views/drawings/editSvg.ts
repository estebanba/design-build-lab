import { moves } from "../../edit/edit";
import type { Preview } from "../../edit/state";

/** Puts every element a preview moved back where the drawing has it. */
export function restoreSvg(host: HTMLElement) {
  host.querySelectorAll(".previewed").forEach((g) => {
    g.removeAttribute("transform");
    g.classList.remove("previewed");
  });
}

/** Shows a drag's preview on a drawing whose sheet shows the project axes `axes` (right, up): each affected
 * element moves and stretches as the build would move it, by a transform on each of its groups (a cut
 * drawing draws an element as several groups, one per face, in depth order). svg x is the first axis; svg y
 * runs down the second. Axes the sheet doesn't show are left alone. */
export function previewSvg(host: HTMLElement, p: Preview, axes: string) {
  restoreSvg(host);
  const dv = p.to - p.from;
  if (!dv) return;
  for (const [id, list] of moves(p.handle, dv)) {
    const groups = [...host.querySelectorAll<SVGGElement>(`[data-id="${CSS.escape(id)}"]`)];
    if (!groups.length) continue;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const g of groups) {
      const b = g.getBBox();
      x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y);
      x1 = Math.max(x1, b.x + b.width); y1 = Math.max(y1, b.y + b.height);
    }
    // x' = a x + e, y' = d y + f
    let a = 1, e = 0, d = 1, f = 0;
    for (const m of list) {
      if (m.axis === axes[0]) {
        const s = x1 > x0 ? (x1 - x0 + m.dhi - m.dlo) / (x1 - x0) : 1;
        a = s;
        e = x0 + m.dlo - x0 * s;
      } else if (m.axis === axes[1]) {
        // up in the project is down in the svg: with v = -y, the interval is [-y1, -y0]
        const L = -y1, H = -y0;
        const s = H > L ? (H - L + m.dhi - m.dlo) / (H - L) : 1;
        d = s;
        f = L * s - L - m.dlo;
      }
    }
    if (a === 1 && e === 0 && d === 1 && f === 0) continue;
    for (const g of groups) {
      g.setAttribute("transform", `matrix(${a} 0 0 ${d} ${e} ${f})`);
      g.classList.add("previewed");
    }
  }
}
