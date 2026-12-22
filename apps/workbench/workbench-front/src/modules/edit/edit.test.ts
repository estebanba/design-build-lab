import { describe, expect, it } from "vitest";
import { dragValue, gripsOf, moves, stretch } from "./edit";
import type { Handle, Param } from "../../core/types";

const tower: Handle = {
  param: "tower_w", label: "Corner tower width", grips: ["E2"],
  effects: [
    { id: "E2", axis: "x", lo: 1, hi: 1 },
    { id: "F", axis: "x", lo: 0, hi: 1 },
    { id: "R1", axis: "x", lo: 1, hi: 0.6667 },
  ],
};
const inset: Handle = { param: "bench_inset", label: "Bench short of the reveal", grips: ["N2"], effects: [{ id: "N2", axis: "x", lo: -1, hi: -1 }] };
const s2: Handle = { param: "s2", label: "Underside S2", grips: ["S2"], effects: [{ id: "S2", axis: "z", lo: 1, hi: 1 }] };
const depth: Handle = { param: "shelf_d", label: "Shelf depth", grips: ["S2"], effects: [{ id: "S2", axis: "y", lo: 0, hi: 1 }] };
const p = (o: Partial<Param>) => ({ key: "k", label: "K", group: "", unit: "mm", step: 1, min: null, max: null, note: "", type: "number", choices: null, default: 0, ...o }) as Param;

describe("gripsOf", () => {
  it("finds the inputs an element is grabbed by, on the axes the view shows", () => {
    expect(gripsOf([tower, s2, depth], "S2", "xz").map((g) => g.handle.param)).toEqual(["s2"]);
    expect(gripsOf([tower, s2, depth], "S2", "yz").map((g) => g.handle.param)).toEqual(["s2", "shelf_d"]);
    expect(gripsOf([tower, s2, depth], "F", "xz")).toEqual([]); // moves, but isn't a grip
  });
  it("takes the face that moves for a stretch, and the sign for an input that pulls the other way", () => {
    expect(gripsOf([depth], "S2", "yz")[0].coef).toBe(1);
    expect(gripsOf([inset], "N2", "xz")[0].coef).toBe(-1);
  });
});

describe("dragValue", () => {
  it("snaps to the step and stays in range", () => {
    expect(dragValue(p({ step: 10, min: 900, max: 2700 }), 1650, 67, 1)).toBe(1720);
    expect(dragValue(p({ step: 10, min: 900, max: 2700 }), 1650, 5000, 1)).toBe(2700);
    expect(dragValue(p({ step: 1 }), 100, 40, -1)).toBe(60); // dragging the bench's end right shortens the inset
  });
});

describe("moves and stretch", () => {
  it("moves every affected face in proportion", () => {
    const m = moves(tower, 30);
    expect(m.get("E2")).toEqual([{ axis: "x", dlo: 30, dhi: 30 }]);
    expect(m.get("F")).toEqual([{ axis: "x", dlo: 0, dhi: 30 }]);
  });
  it("stretches an interval, keeping points in proportion", () => {
    expect(stretch(1100, 1100, 1500, 0, 50)).toBe(1100);
    expect(stretch(1500, 1100, 1500, 0, 50)).toBe(1550);
    expect(stretch(1300, 1100, 1500, 0, 50)).toBe(1325);
    expect(stretch(10, 10, 10, 5, 5)).toBe(15);
  });
});
