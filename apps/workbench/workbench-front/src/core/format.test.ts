import { describe, expect, it } from "vitest";
import { choiceLabel, summaryValue, versionTime } from "./format";
import { splitTitle } from "../ui/SheetPicker";

describe("choiceLabel", () => {
  it("writes sizes with a times sign", () => expect(choiceLabel("30x10")).toBe("30 × 10"));
  it("leaves words with an x alone (review B13)", () => {
    expect(choiceLabel("box")).toBe("box");
    expect(choiceLabel("mixed")).toBe("mixed");
  });
});

describe("versionTime", () => {
  const now = new Date("2026-12-22T12:00:00Z");
  it("shows day and time this year", () => expect(versionTime("2026-12-20T20:41:50Z", now)).toMatch(/^20 Dec, \d\d:41$/));
  it("shows the year for another year", () => expect(versionTime("2025-03-02T10:00:00Z", now)).toBe("2 Mar 2025"));
  it("shows an unreadable date as written instead of throwing (review B2)", () => expect(versionTime("2026-12-20 abends", now)).toBe("2026-12-20 abends"));
});

describe("splitTitle", () => {
  it("splits a sub-project prefix", () => expect(splitTitle("Shelves: cut list")).toEqual({ group: "Shelves", label: "Cut list" }));
  it("puts a plain title in the fallback group", () => expect(splitTitle("Elevation", "Drawings")).toEqual({ group: "Drawings", label: "Elevation" }));
});

describe("summaryValue", () => {
  const NB = "\u00a0";
  it("formats a checked number with its limit and unit on one line", () => {
    expect(summaryValue({ label: "x", value: "1.41 of 1.5 mm", number: 1.41, unit: "mm", of: 1.5 })).toBe(`1.41${NB}of${NB}1.5${NB}mm`);
  });
  it("formats an estimated cost as euros", () => {
    expect(summaryValue({ label: "Cost", value: "about 1384 EUR", number: 1384, unit: "EUR", approx: true })).toBe(`≈${NB}€1,384`);
  });
  it("shows a bare count and falls back to the text", () => {
    expect(summaryValue({ label: "n", value: "4", number: 4 })).toBe("4");
    expect(summaryValue({ label: "Checks", value: "all pass" })).toBe("all pass");
  });
});
