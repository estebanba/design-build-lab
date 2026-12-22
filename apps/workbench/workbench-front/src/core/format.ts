/** Small text helpers shared by the panels (and tested in format.test.ts). */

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
