import { Iso, tipAbout, type V3 } from "./iso";

/** Concept storyboards for the help modal: a few simple frames that explain an idea with a generic example
 * (not the project's model), one step per frame, in the manner of an architect's concept diagram: plain
 * axonometric blocks, one red accent for what changes, one bold word and one sentence per frame.
 * Numbers that come from the build (the limit, this build's value) are passed in `data`. */

export interface Frame {
  word: string;
  caption: string; // **bold** marks the key word
  draw: (iso: Iso) => void;
}

const sag = (amount: number) => (u: number) => amount * Math.sin(Math.PI * u);

// ---------------------------------------------------------------- shelf front drop (droop)
/** A slice of shelf on one bracket, as in a section: the bracket sits at the slice's visible end. */
function bracketScene(iso: Iso, deg: number, opts: { y0?: number; bar?: number; load?: boolean; ghost?: boolean; tone?: "paper" | "accent-soft" } = {}) {
  const y0 = opts.y0 ?? 0, bar = opts.bar ?? 5;
  const t = tipAbout(0, 30, deg);
  iso.box([2, y0, 30 + bar], [96, 40, 7], opts.tone ?? "paper", t); // the shelf (a slice)
  iso.box([0, y0 + 32, 30], [86, 8, bar], "ink", t); // arm under the shelf
  iso.box([0, y0 + 32, 30 + bar], [bar, 8, 58], "ink", t); // leg on the wall
  if (opts.ghost) iso.ghost([2, y0, 30 + bar], [96, 40, 7]);
  if (opts.load) for (const x of [40, 64, 88]) iso.arrow([x, y0 + 20, 92], [x, y0 + 20, 44 - deg * 1.4], "iso-arrow-accent");
}
const wall = (iso: Iso, len = 50, h = 110) => iso.box([-14, -4, 0], [14, len, h], "grey");

export const droop = (d: { droop: number; limit: number }): Frame[] => [
  {
    word: "Bracket",
    caption: "A **bracket** is the L-shaped steel support under a shelf: one leg on the wall, one leg under the board.",
    draw: (iso) => { wall(iso); bracketScene(iso, 0); iso.text([72, 0, 92], "bracket", "iso-text-accent"); iso.line([[66, 0, 88], [6, 36, 74]], "iso-dim-accent"); },
  },
  {
    word: "Load",
    caption: "**Load** is the weight on the shelf: books, jars, plates. It pushes down on the leg under the board.",
    draw: (iso) => { wall(iso); bracketScene(iso, 0, { load: true }); iso.text([96, 20, 96], "weight", "iso-text-accent"); },
  },
  {
    word: "Droop",
    caption: "Steel bends a little. The leg dips like a diving board and the shelf tips: **droop** is how far the front edge sinks.",
    draw: (iso) => {
      wall(iso);
      bracketScene(iso, 10, { ghost: true });
      const a = tipAbout(0, 30, 10)([98, 0, 42]);
      iso.line([[98, -8, 42], [a[0], -8, a[2]]], "iso-dim-accent");
      iso.text([a[0] + 6, -10, (42 + a[2]) / 2], "droop", "iso-text-accent");
    },
  },
  {
    word: "Thickness",
    caption: "Twice as thick is about **8× stiffer**: stiffness grows with the thickness cubed. Same load, a much smaller drop.",
    draw: (iso) => {
      wall(iso, 130);
      bracketScene(iso, 12, { bar: 3, ghost: true });
      bracketScene(iso, 1.5, { y0: 80, bar: 6, ghost: true });
      iso.text([104, 10, 8], "thin", "iso-text-accent");
      iso.text([104, 90, 30], "2× thick", "iso-text");
    },
  },
  {
    word: "Limit",
    caption: `Under **${d.limit} mm** nobody sees the tilt and nothing rolls off. This shelf: ${d.droop} mm with a heavy load.`,
    draw: (iso) => {
      wall(iso);
      bracketScene(iso, 1.2, { ghost: true });
      iso.box([60, 14, 42.5], [9, 9, 9], "grey", tipAbout(0, 30, 1.2));
      iso.text([104, -6, 46], `≤ ${d.limit} mm`, "iso-text-accent");
    },
  },
];

// ---------------------------------------------------------------- lid bend
const supports = (iso: Iso, x0: number, x1: number) => {
  iso.box([x0, 0, 0], [14, 50, 30], "grey");
  iso.box([x1 - 14, 0, 0], [14, 50, 30], "grey");
};

export const lid = (d: { deflection: number; limit: number }): Frame[] => [
  {
    word: "Span",
    caption: "**Span** is the free distance between the things holding a board up, like a plank between two chairs.",
    draw: (iso) => {
      supports(iso, 0, 160);
      iso.box([0, 0, 30], [160, 50, 5], "paper");
      iso.line([[14, 62, 26], [146, 62, 26]], "iso-dim-accent");
      iso.text([80, 80, 14], "span", "iso-text-accent", "middle");
    },
  },
  {
    word: "Bend",
    caption: "Stand in the middle and it **bends**. Double the span and it bends about 8× as much.",
    draw: (iso) => {
      supports(iso, 0, 160);
      iso.ghost([0, 0, 30], [160, 50, 5]);
      iso.plank([0, 0, 30], [160, 50, 5], sag(14), "accent-soft");
      iso.arrow([80, 25, 95], [80, 25, 22], "iso-arrow-accent");
      iso.text([84, 25, 98], "a person", "iso-text-accent");
    },
  },
  {
    word: "Four edges",
    caption: "Hold the board on **all four edges** and it has far less to do. That is the frame under the bench lids.",
    draw: (iso) => {
      iso.box([0, 0, 0], [160, 8, 30], "grey").box([0, 42, 0], [160, 8, 30], "grey");
      iso.box([0, 8, 0], [10, 34, 30], "grey").box([150, 8, 0], [10, 34, 30], "grey");
      iso.plank([0, 0, 30], [160, 50, 5], sag(2), "paper");
      iso.arrow([80, 25, 95], [80, 25, 37], "iso-arrow-accent");
      iso.text([84, 25, 98], "same person", "iso-text");
    },
  },
  {
    word: "Grain",
    caption: "Wood is about **3× stiffer along its grain** than across it. Our lids span across, so the check counts a third.",
    draw: (iso) => {
      iso.box([0, 0, 0], [110, 40, 5], "paper");
      for (const y of [8, 16, 24, 32]) iso.line([[4, y, 5], [106, y, 5]], "iso-grain", false);
      iso.box([0, 60, 0], [40, 90, 5], "paper");
      for (const x of [8, 16, 24, 32]) iso.line([[x, 64, 5], [x, 146, 5]], "iso-grain", false);
      iso.text([116, 20, 6], "along", "iso-text");
      iso.text([44, 110, 6], "across ⅓", "iso-text-accent");
    },
  },
  {
    word: "Limit",
    caption: `A seat feels springy beyond **span / 300**: 1 mm on a 300 mm span. These lids: ${d.deflection} mm, ${d.limit} mm allowed.`,
    draw: (iso) => {
      supports(iso, 0, 160);
      iso.plank([0, 0, 30], [160, 50, 5], sag(1.5), "paper");
      iso.text([80, 84, 10], "bend ≤ span ÷ 300", "iso-text-accent", "middle");
    },
  },
];

// ---------------------------------------------------------------- checks
const beam = (iso: Iso, amount: number, tone: "paper" | "accent-soft" = "paper", thick = 6, y = 0) => {
  iso.box([0, y + 10, 0], [10, 20, 20], "grey").box([150, y + 10, 0], [10, 20, 20], "grey");
  iso.plank([0, y, 20], [160, 40, thick], sag(amount), tone);
};

export const checks = (d: { n: number; n_fail: number }): Frame[] => [
  {
    word: "Simplify",
    caption: "A real part is replaced by a **simple picture**: a shelf becomes a plank lying on supports.",
    draw: (iso) => {
      iso.box([-70, 0, 0], [8, 50, 70], "grey");
      bracketSmall(iso);
      iso.arrow([-20, 60, 40], [10, 90, 40], "iso-arrow");
      iso.box([30, 100, 0], [8, 16, 14], "grey").box([132, 100, 0], [8, 16, 14], "grey");
      iso.box([30, 96, 14], [110, 24, 4], "paper");
    },
  },
  {
    word: "Worst load",
    caption: "Put on the **worst realistic weight**: every shelf full, a heavy row of jars, a person on a lid.",
    draw: (iso) => { beam(iso, 0); for (const x of [30, 60, 90, 120]) iso.arrow([x, 20, 70], [x, 20, 28], "iso-arrow-accent"); },
  },
  {
    word: "Calculate",
    caption: "Work out how far it **bends** and how hard the material is **working** inside (stress).",
    draw: (iso) => {
      iso.ghost([0, 0, 20], [160, 40, 6]);
      beam(iso, 10, "accent-soft");
      iso.line([[80, 48, 26], [80, 48, 16]], "iso-dim-accent");
      iso.text([100, 70, 2], "how far?", "iso-text-accent");
    },
  },
  {
    word: "Compare",
    caption: "Compare each result with a **limit** chosen for how it feels in use, long before anything breaks.",
    draw: (iso) => {
      iso.box([0, 0, 0], [160, 16, 6], "grey");
      iso.box([0, 0, 6], [96, 16, 3], "ink");
      iso.line([[120, -6, 12], [120, 22, 12]], "iso-dim-accent");
      iso.text([122, -8, 16], "limit", "iso-text-accent");
      iso.text([40, 24, 2], "result", "iso-text");
    },
  },
  {
    word: "Redesign",
    caption: `If it fails, **change the design**, never the limit. Here ${d.n - d.n_fail} of ${d.n} checks pass.`,
    draw: (iso) => {
      beam(iso, 12, "accent-soft", 4);
      iso.text([170, 20, 0], "✗ too thin", "iso-text-accent");
      beam(iso, 1, "paper", 10, 90);
      iso.text([170, 110, 10], "✓ thicker", "iso-text");
    },
  },
];

function bracketSmall(iso: Iso) {
  iso.box([-62, 20, 30], [40, 6, 3], "ink").box([-62, 20, 33], [3, 6, 30], "ink");
  iso.box([-62, 0, 33], [46, 50, 4], "paper");
}

// ---------------------------------------------------------------- cost
export const cost = (d: { categories: { name: string; eur: number }[]; status: Record<string, number>; total: number }): Frame[] => [
  {
    word: "Quantities",
    caption: "Every part in the model becomes a **quantity**: a count, an area, a length.",
    draw: (iso) => {
      for (let i = 0; i < 3; i++) iso.box([0, 0, i * 6], [90, 30, 4], "paper");
      iso.text([96, 0, 10], "3 boards", "iso-text");
      iso.box([0, 80, 0], [40, 6, 4], "ink").box([0, 80, 4], [4, 6, 30], "ink");
      iso.text([46, 80, 4], "18 brackets", "iso-text");
      for (let i = 0; i < 9; i++) iso.box([((i % 3) * 8), 150 + Math.floor(i / 3) * 8, 0], [5, 5, 5], "grey");
      iso.text([30, 160, 0], "72 screws", "iso-text");
    },
  },
  {
    word: "Round up",
    caption: "Shops sell in **whole units**: sheets, packs of 100, cans. 72 screws means buying a pack of 100.",
    draw: (iso) => {
      iso.box([0, 0, 0], [110, 110, 12], "grey");
      for (let i = 0; i < 100; i++) {
        const x = 3 + (i % 10) * 10.5, y = 3 + Math.floor(i / 10) * 10.5;
        iso.box([x, y, 12], [8, 8, 3], i < 72 ? "ink" : "accent-soft");
      }
      iso.text([115, 60, 6], "28 extra", "iso-text-accent");
    },
  },
  {
    word: "× Price",
    caption: "Each unit **× its price** (incl. VAT), looked up in a German shop: toom, Hornbach, OBI.",
    draw: (iso) => {
      iso.box([0, 0, 0], [50, 50, 30], "paper");
      iso.text([70, 25, 20], "× €", "iso-text-big", "start");
      iso.box([0, 80, 0], [50, 50, 30], "paper");
      iso.text([70, 105, 20], "= €€", "iso-text-big", "start");
    },
  },
  {
    word: "Certainty",
    caption: "Prices are **listed** (seen on a shop page), **estimated** (our guess) or **quoted** (made to order: ask a maker).",
    draw: (iso) => {
      iso.box([0, 0, 0], [40, 40, 40], "ink");
      iso.text([0, 48, -6], "listed", "iso-text");
      iso.box([0, 70, 0], [40, 40, 40], "grey");
      iso.text([0, 118, -6], "estimate", "iso-text");
      iso.box([0, 140, 0], [40, 40, 40], "none", undefined, true);
      iso.text([0, 188, -6], "quote", "iso-text-accent");
    },
  },
  {
    word: "Sum",
    caption: `Add it all up: about **${d.total} EUR** for this niche. The blocks show where the money goes, by kind of thing.`,
    draw: (iso) => {
      let z = 0;
      const total = d.categories.reduce((a, c) => a + c.eur, 0) || 1;
      d.categories.forEach((c, i) => {
        const h = Math.max(3, (c.eur / total) * 150);
        iso.box([0, 0, z], [60, 60, h], i === 0 ? "ink" : i === 1 ? "accent-soft" : "paper");
        iso.text([66, 0, z + h / 2], `${c.name} ${Math.round((100 * c.eur) / total)} %`, i === 1 ? "iso-text-accent" : "iso-text");
        z += h;
      });
    },
  },
];

// ---------------------------------------------------------------- board: how parts are placed on a sheet
const PARTS: { ref: string; l: number; w: number }[] = [
  { ref: "A", l: 120, w: 50 }, { ref: "B", l: 90, w: 50 }, { ref: "C", l: 200, w: 30 }, { ref: "D", l: 80, w: 30 }, { ref: "E", l: 60, w: 25 },
];
// first fit, widest first, on a 250 × 125 sheet (no kerf, for clarity)
const PLACED: Record<string, [number, number]> = { A: [0, 0], B: [120, 0], C: [0, 50], D: [0, 80], E: [80, 80] };
const SHEET: [number, number] = [250, 125];

function sheet(iso: Iso) {
  iso.box([0, 0, 0], [SHEET[0], SHEET[1], 4], "grey");
}
function piece(iso: Iso, ref: string, at: V3, tone: "paper" | "accent-soft" = "paper") {
  const p = PARTS.find((q) => q.ref === ref)!;
  iso.box(at, [p.l, p.w, 4], tone);
  iso.text([at[0] + p.l / 2, at[1] + p.w / 2, at[2] + 6], ref, "iso-text", "middle");
}

export const nesting = (d: { sheets: number }): Frame[] => [
  {
    word: "Parts",
    caption: "Start from the **parts**: rectangles, each with its grain running along its length.",
    draw: (iso) => {
      let y = 0;
      for (const [i, p] of [PARTS[2], PARTS[0], PARTS[4], PARTS[1], PARTS[3]].entries()) {
        piece(iso, p.ref, [i * 20, y, 0]);
        y += p.w + 14;
      }
    },
  },
  {
    word: "Sort",
    caption: "**Sort** them widest first: wide parts decide the strips, small ones fill the gaps later.",
    draw: (iso) => {
      let y = 0;
      for (const p of PARTS) { piece(iso, p.ref, [0, y, 0]); y += p.w + 10; }
      iso.arrow([-24, 0, 0], [-24, y - 20, 0], "iso-arrow");
      iso.text([-28, y / 2, 0], "widest first", "iso-text", "end");
    },
  },
  {
    word: "Rip",
    caption: "Saw a long **strip** off the sheet, as wide as the widest part: a rip cut, along the grain.",
    draw: (iso) => {
      sheet(iso);
      iso.line([[0, 50, 4], [250, 50, 4]], "iso-cut");
      iso.text([272, 25, 4], "strip 1", "iso-text-accent");
    },
  },
  {
    word: "First fit",
    caption: "Crosscut each strip into parts. Each next part goes into the **first strip where it fits**; if none, start a new strip.",
    draw: (iso) => {
      sheet(iso);
      for (const r of ["A", "B", "C", "D", "E"]) piece(iso, r, [PLACED[r][0], PLACED[r][1], 4], r === "E" ? "accent-soft" : "paper");
      iso.line([[110, 93, 9], [110, 146, 0]], "iso-dim-accent");
      iso.text([110, 156, 0], "E fits beside D", "iso-text-accent", "middle");
    },
  },
  {
    word: "Offcut",
    caption: `What's left is **offcut** (waste). A simple rule, easy for the store's saw, not a perfect optimisation. This niche: ${d.sheets} sheets.`,
    draw: (iso) => {
      sheet(iso);
      for (const r of ["A", "B", "C", "D", "E"]) piece(iso, r, [PLACED[r][0], PLACED[r][1], 4]);
      iso.box([210, 0, 4], [40, 50, 1], "accent-soft").box([200, 50, 4], [50, 30, 1], "accent-soft").box([140, 80, 4], [110, 30, 1], "accent-soft").box([0, 110, 4], [250, 15, 1], "accent-soft");
      iso.line([[228, 118, 6], [262, 146, 0]], "iso-dim-accent");
      iso.text([268, 152, 0], "offcut", "iso-text-accent");
    },
  },
];

export function storyboard(data: Record<string, any>): Frame[] | null {
  switch (data.kind) {
    case "concept-droop": return droop(data as any);
    case "concept-lid": return lid(data as any);
    case "concept-checks": return checks(data as any);
    case "concept-cost": return cost(data as any);
    case "concept-nesting": return nesting(data as any);
    default: return null;
  }
}
