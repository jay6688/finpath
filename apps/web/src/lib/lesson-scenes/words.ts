// Every comparing word a lesson uses (more, most, half, longer…) and every
// "right" guess is decided here, from exact amounts, for the company on screen.
// When nothing clearly fits, the answer is null and the caller leaves the word,
// or the whole guess, out.
import { inWords } from "./write.ts";

const ratio = (part: number, whole: number) => (whole > 0 && Number.isFinite(part) ? part / whole : null);

/* ---------- guesses: index of the choice that clearly fits, or null ---------- */

export const longerChoices = ["Longer", "Shorter", "About the same"];
export function longerAnswer(now: number, before: number): number | null {
  const r = ratio(now, before);
  if (r === null) return null;
  if (r >= 1.02) return 0;
  if (r <= 0.98) return 1;
  return r >= 0.99 && r <= 1.01 ? 2 : null;
}

export const leftChoices = ["More than half", "About half", "Less than a third"];
export function leftAnswer(left: number, whole: number): number | null {
  const r = ratio(left, whole);
  if (r === null || r < 0) return null;
  if (r > 0.55) return 0;
  if (r >= 0.45) return 1;
  return r < 0.32 ? 2 : null;
}

export const cashChoices = ["More cash", "Less cash", "The same"];
export function cashAnswer(cash: number, profit: number): number | null {
  const r = ratio(cash, profit);
  if (r === null) return null;
  if (r >= 1.02) return 0;
  if (r <= 0.98) return 1;
  return r >= 0.99 && r <= 1.01 ? 2 : null;
}

export const whereChoices = ["Equipment and buildings", "Its shareholders", "It stayed in the bank"];
/** Where more than half of the cash from the business went. */
export function whereAnswer(cash: number, uses: { equipment: number; shareholders: number; kept: number }): number | null {
  const parts = [uses.equipment, uses.shareholders, uses.kept].map((use) => ratio(use, cash) ?? 0);
  const index = parts.findIndex((part) => part > 0.5);
  return index === -1 ? null : index;
}

export const sizeChoices = ["A small piece", "About half", "Most of it"];
export function sizeAnswer(piece: number, whole: number): number | null {
  const r = ratio(piece, whole);
  if (r === null || r < 0) return null;
  if (r < 0.25) return 0;
  if (r >= 0.45 && r <= 0.55) return 1;
  return r > 0.6 ? 2 : null;
}

export const owesChoices = ["Less than it owns", "About the same", "More than it owns"];
export function owesAnswer(owed: number, owned: number): number | null {
  const r = ratio(owed, owned);
  if (r === null) return null;
  if (r <= 0.9) return 0;
  if (r >= 0.97 && r <= 1.03) return 1;
  return r > 1.05 ? 2 : null;
}

/** Three amounts, ten times apart; the middle one is right. */
export function perShareChoices(eps: number): string[] | null {
  if (!(eps >= 1)) return null;
  const whole = Math.round(eps);
  const show = (amount: number) => (amount < 1 ? `$${amount.toFixed(2)}` : `$${Math.round(amount)}`);
  return [`About ${show(whole / 10)}`, `About ${show(whole)}`, `About ${show(whole * 10)}`];
}

/** The largest one, when no other company equals it. */
export function largestIndex(amounts: number[]): number | null {
  if (amounts.length < 2) return null;
  const largest = Math.max(...amounts);
  const at = amounts.indexOf(largest);
  return amounts.lastIndexOf(largest) === at ? at : null;
}

/* ---------- sentence parts ---------- */

/** "More than half the strip is gone.", after a cut. Null when no plain word fits. */
export function goneSentence(gone: number, whole: number): string | null {
  const r = ratio(gone, whole);
  if (r === null) return null;
  if (r > 0.5) return "More than half the strip is gone.";
  if (r > 0.45) return "Almost half the strip is gone.";
  return r < 0.1 ? "Most of the strip is still there." : null;
}

/** "less than a third of the strip" */
export function leftPhrase(left: number, whole: number): string | null {
  const r = ratio(left, whole);
  if (r === null || r <= 0) return null;
  if (r < 0.1) return "less than a tenth of the strip";
  if (r < 1 / 3) return "less than a third of the strip";
  if (r < 0.5) return "less than half of the strip";
  return r > 0.5 ? "more than half of the strip" : "half of the strip";
}

/** "a small piece" / "more than half the strip" */
export function piecePhrase(piece: number, whole: number): string | null {
  const r = ratio(piece, whole);
  if (r === null) return null;
  if (r < 0.25) return "a small piece";
  if (r < 0.5) return "less than half the strip";
  return r > 0.5 ? "more than half the strip" : "half the strip";
}

/** Cash next to profit: "much more than the profit". */
export function morePhrase(cash: number, profit: number): { words: string; longer: "longer" | "shorter" | null } {
  const r = ratio(cash, profit);
  if (r === null || cash === profit) return { words: "the same as the profit", longer: null };
  if (cash > profit) return { words: r >= 1.25 ? "much more than the profit" : "more than the profit", longer: "longer" };
  return { words: r <= 0.75 ? "much less than the profit" : "less than the profit", longer: "shorter" };
}

/** Length of one strip next to another: "a little longer", "about half as long". */
export function lengthPhrase(strip: number, other: number): string {
  const r = ratio(strip, other);
  if (r === null) return "a different length";
  if (r >= 0.99 && r <= 1.01) return "almost the same length";
  if (r > 1.9 && r < 2.1) return "about twice as long";
  if (r > 0.45 && r < 0.55) return "about half as long";
  if (r > 1) return r < 1.15 ? "a little longer" : "longer";
  return r > 0.85 ? "a little shorter" : "shorter";
}

/** True only when one part really is most of the whole; "most" needs a clear majority. */
export const isMost = (part: number, whole: number) => (ratio(part, whole) ?? 0) >= 0.6;

/** Too thin to see at this scale. */
export const barelyVisible = (amount: number, whole: number) => Math.abs(ratio(Math.abs(amount), whole) ?? 1) < 0.01;

/**
 * What several years in a row did. `changes` are year-over-year percentages,
 * oldest first: "Sales fell a little in FY2023, then grew three years in a row."
 */
export function yearsSentence(changes: Array<{ fiscalYear: number; percent: number }>): string | null {
  if (changes.length < 2) return null;
  const up = changes.filter((change) => change.percent > 0).length;
  const down = changes.filter((change) => change.percent < 0).length;
  const last = changes.at(-1);
  if (!last || last.percent === 0) return null;
  if (up === changes.length) return `Sales grew in each of these ${inWords(up)} years.`;
  if (down === changes.length) return `Sales fell in each of these ${inWords(down)} years.`;
  const rising = last.percent > 0;
  let streak = 0;
  for (let index = changes.length - 1; index >= 0 && changes[index].percent > 0 === rising && changes[index].percent !== 0; index -= 1) streak += 1;
  const turn = changes[changes.length - 1 - streak];
  if (turn && turn.percent !== 0 && streak >= 2) {
    const little = Math.abs(turn.percent) < 5 ? " a little" : "";
    return `Sales ${turn.percent < 0 ? "fell" : "grew"}${little} in FY${turn.fiscalYear}, then ${rising ? "grew" : "fell"} ${inWords(streak)} years in a row.`;
  }
  return `Sales grew in ${inWords(up)} of these ${inWords(changes.length)} years.`;
}
