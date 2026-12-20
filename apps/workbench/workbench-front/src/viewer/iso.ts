/** A tiny isometric drawing engine for concept diagrams, in plain SVG: boxes, bent planks, lines, arrows and
 * text in 3D, projected isometrically and drawn back to front. World axes: x to the right and towards you,
 * y to the left and towards you, z up. The viewer looks from (+x, +y, +z), so a face is visible when its
 * normal points that way. Colours are CSS classes (see styles.css, .iso-*), so the drawings follow the theme. */

export type V3 = [number, number, number];
export type Tone = "paper" | "grey" | "ink" | "accent" | "accent-soft" | "none";

interface Poly { kind: "poly"; pts: V3[]; tone: Tone; depth: number; dashed?: boolean; side: number; seam?: boolean }
interface Line { kind: "line"; pts: V3[]; cls: string; depth: number; arrow?: boolean }
interface Text { kind: "text"; at: V3; text: string; cls: string; depth: number; anchor: "start" | "middle" | "end" }
type Item = Poly | Line | Text;

const C30 = Math.cos(Math.PI / 6);
const S30 = 0.5;

export function project([x, y, z]: V3): [number, number] {
  return [(x - y) * C30, (x + y) * S30 - z];
}

const depthOf = (pts: V3[]) => pts.reduce((a, p) => a + p[0] + p[1] + p[2], 0) / pts.length;

function normal(pts: V3[]): V3 {
  const [a, b, c] = pts;
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
}

export type Transform = (p: V3) => V3;

/** Rotation about a line parallel to the y axis through (px, *, pz): tips things forward (towards +x, down). */
export const tipAbout = (px: number, pz: number, deg: number): Transform => {
  const a = (deg * Math.PI) / 180;
  return ([x, y, z]) => {
    const dx = x - px, dz = z - pz;
    return [px + dx * Math.cos(a) + dz * Math.sin(a), y, pz - dx * Math.sin(a) + dz * Math.cos(a)];
  };
};

export class Iso {
  items: Item[] = [];

  /** An axis-aligned box from its min corner and size, optionally transformed (tipped, bent). */
  box(o: V3, s: V3, tone: Tone = "paper", t?: Transform, dashed = false, seam = false) {
    const [x, y, z] = o, [dx, dy, dz] = s;
    const P = (a: number, b: number, c: number): V3 => (t ? t([x + a, y + b, z + c]) : [x + a, y + b, z + c]);
    const faces: V3[][] = [
      [P(0, 0, dz), P(dx, 0, dz), P(dx, dy, dz), P(0, dy, dz)], // top
      [P(0, 0, 0), P(0, dy, 0), P(dx, dy, 0), P(dx, 0, 0)], // bottom
      [P(dx, 0, 0), P(dx, dy, 0), P(dx, dy, dz), P(dx, 0, dz)], // +x
      [P(0, 0, 0), P(0, 0, dz), P(0, dy, dz), P(0, dy, 0)], // -x
      [P(0, dy, 0), P(0, dy, dz), P(dx, dy, dz), P(dx, dy, 0)], // +y
      [P(0, 0, 0), P(dx, 0, 0), P(dx, 0, dz), P(0, 0, dz)], // -y
    ];
    faces.forEach((f, i) => {
      const n = normal(f);
      if (n[0] + n[1] + n[2] <= 1e-9) return; // facing away
      this.items.push({ kind: "poly", pts: f, tone, depth: depthOf(f), dashed, side: i === 0 ? 0 : i === 2 ? 1 : 2, seam });
    });
    return this;
  }

  /** A plank along x that sags by `sag(x01)` (0..1 along its length), drawn in segments. */
  plank(o: V3, s: V3, sag: (u: number) => number, tone: Tone = "paper", n = 16) {
    const [x, y, z] = o, [dx, dy, dz] = s;
    for (let i = 0; i < n; i++) {
      const u0 = i / n, u1 = (i + 1) / n;
      const t: Transform = ([px, py, pz]) => {
        const u = (px - x) / dx;
        return [px, py, pz - sag(u)];
      };
      this.box([x + u0 * dx, y, z], [(u1 - u0) * dx, dy, dz], tone, t, false, true);
    }
    // one clean outline instead of the segments' edges
    const edge = (yy: number, zz: number): V3[] =>
      Array.from({ length: n + 1 }, (_, i) => [x + (i / n) * dx, yy, zz - sag(i / n)] as V3);
    this.line(edge(y + dy, z), "iso-line");
    this.line(edge(y + dy, z + dz), "iso-line");
    this.line(edge(y, z + dz), "iso-line");
    this.line([[x + dx, y, z + dz - sag(1)], [x + dx, y + dy, z + dz - sag(1)], [x + dx, y + dy, z - sag(1)]], "iso-line");
    this.line([[x, y + dy, z - sag(0)], [x, y + dy, z + dz - sag(0)]], "iso-line");
    return this;
  }

  /** Only the edges of a box, dashed: what something looked like before. */
  ghost(o: V3, s: V3) {
    const [x, y, z] = o, [dx, dy, dz] = s;
    const c: V3[] = [[x, y, z], [x + dx, y, z], [x + dx, y + dy, z], [x, y + dy, z], [x, y, z + dz], [x + dx, y, z + dz], [x + dx, y + dy, z + dz], [x, y + dy, z + dz]];
    const e = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
    for (const [a, b] of e) this.items.push({ kind: "line", pts: [c[a], c[b]], cls: "iso-ghost", depth: 1e6 });
    return this;
  }

  line(pts: V3[], cls = "iso-line", onTop = true) {
    this.items.push({ kind: "line", pts, cls, depth: onTop ? 1e6 : depthOf(pts) });
    return this;
  }

  arrow(from: V3, to: V3, cls = "iso-arrow") {
    this.items.push({ kind: "line", pts: [from, to], cls, depth: 1e6 + 1, arrow: true });
    return this;
  }

  text(at: V3, text: string, cls = "iso-text", anchor: "start" | "middle" | "end" = "start") {
    this.items.push({ kind: "text", at, text, cls, depth: 2e6, anchor });
    return this;
  }

  /** The SVG markup, its viewBox fitted to what was drawn (with a margin). */
  svg(): { viewBox: string; body: string } {
    const xs: number[] = [], ys: number[] = [];
    const out: string[] = [];
    const sorted = [...this.items].sort((a, b) => a.depth - b.depth);
    for (const it of sorted) {
      if (it.kind === "poly") {
        const p = it.pts.map(project);
        p.forEach(([a, b]) => { xs.push(a); ys.push(b); });
        out.push(`<polygon points="${p.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(" ")}" class="iso-${it.tone} iso-side${it.side}${it.dashed ? " iso-dashed" : ""}${it.seam ? " iso-seam" : ""}"/>`);
      } else if (it.kind === "line") {
        const p = it.pts.map(project);
        p.forEach(([a, b]) => { xs.push(a); ys.push(b); });
        out.push(`<polyline points="${p.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(" ")}" class="${it.cls}"${it.arrow ? ' marker-end="url(#iso-head)"' : ""}/>`);
      } else {
        const [a, b] = project(it.at);
        const cw = 8.5; // width of a character at the drawings' text size
        xs.push(a, a + (it.anchor === "start" ? it.text.length * cw : it.anchor === "middle" ? it.text.length * cw / 2 : 0));
        if (it.anchor !== "start") xs.push(a - it.text.length * (it.anchor === "end" ? cw : cw / 2));
        ys.push(b - 16, b + 5);
        out.push(`<text x="${a.toFixed(1)}" y="${b.toFixed(1)}" class="${it.cls}" text-anchor="${it.anchor}">${escapeXml(it.text)}</text>`);
      }
    }
    const m = 12;
    const x0 = Math.min(...xs) - m, y0 = Math.min(...ys) - m;
    const w = Math.max(...xs) - x0 + m, h = Math.max(...ys) - y0 + m;
    const defs = `<defs><marker id="iso-head" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="iso-head"/></marker></defs>`;
    return { viewBox: `${x0.toFixed(1)} ${y0.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`, body: defs + out.join("") };
  }
}

function escapeXml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
