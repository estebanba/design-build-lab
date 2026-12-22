/** Small text helpers shared by the panels (and tested in format.test.ts). */

import type { SummaryItem } from "./types";

/** "30x10" reads as 30 × 10; a word with an x in it ("box", "mixed") stays a word. */
export const choiceLabel = (c: string) => c.replace(/(\d)\s*x\s*(\d)/g, "$1 × $2");

const when = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const whenOtherYear = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** A version's time: "20 Dec, 21:41" this year, "2 Mar 2025" another year; a date that can't be read (a
 * hand-edited file) is shown as written, never thrown on. */
export function versionTime(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return (d.getFullYear() === now.getFullYear() ? when : whenOtherYear).format(d);
}

const plain = new Intl.NumberFormat("en", { maximumFractionDigits: 2, useGrouping: false }); // mm as in the drawings
const money = new Intl.NumberFormat("en", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const NB = "\u00a0"; // a number keeps its unit and its limit on one line

/** A summary value as shown: "1.41 of 1.5 mm", "≈ €1,384", "4"; the Python's text when there is no number. */
export function summaryValue(s: SummaryItem): string {
  if (s.number === undefined) return s.value;
  const n = s.unit === "EUR" ? money.format(s.number) : plain.format(s.number);
  const of = s.of !== undefined ? `${NB}of${NB}${s.unit === "EUR" ? money.format(s.of) : plain.format(s.of)}` : "";
  const unit = s.unit && s.unit !== "EUR" ? `${NB}${s.unit}` : "";
  return `${s.approx ? `≈${NB}` : ""}${n}${of}${unit}`;
}

/** The modifier key's name for shortcuts: ⌘ on a Mac, Ctrl elsewhere. */
export const MOD = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+";
