// Small helpers for writing steps: sentences with figures in them, and where
// each figure comes from. A figure is always passed in; none is typed here.
import { formatBillions, formatDate, formatSignedBillions } from "../../components/v3/format.ts";
import type { Evidence } from "../paper-scene.ts";
import type { LiveValue, Piece, Rich, Source } from "./types.ts";

export type Figure = { figure: string; ev: Evidence; source?: string };

export const figure = (text: string, ev: Evidence, source?: string): Figure => ({ figure: text, ev, ...(source ? { source } : {}) });
/** One decimal in billions, like every amount in the body. */
export const billions = (amount: number, ev: Evidence, source?: string): Figure => figure(formatBillions(amount), ev, source);
export const signed = (amount: number, ev: Evidence, source?: string): Figure => figure(formatSignedBillions(amount), ev, source);
export const term = (word: string): Piece => ({ term: word });
export const live = (value: LiveValue, ev: Evidence): Piece => ({ live: value, ev });

/** say`Apple took in ${revenue}.` */
export function say(text: TemplateStringsArray, ...values: Array<Piece | Rich | null>): Rich {
  const pieces: Rich = [];
  const push = (piece: Piece) => {
    const last = pieces.length - 1;
    if (typeof piece === "string" && typeof pieces[last] === "string") pieces[last] = `${pieces[last]}${piece}`;
    else if (piece !== "") pieces.push(piece);
  };
  text.forEach((part, index) => {
    push(part);
    const value = values[index];
    if (Array.isArray(value)) value.forEach(push);
    else if (value !== null && value !== undefined) push(value);
  });
  return pieces;
}

/** The sentence as plain words, for tests, page descriptions and "All steps as text". */
export function plainText(rich: Rich, fill: (piece: { live: LiveValue }) => string = () => "…"): string {
  return rich
    .map((piece) =>
      typeof piece === "string" ? piece : "figure" in piece ? piece.figure : "term" in piece ? piece.term : fill(piece),
    )
    .join("");
}

/* ---------- where a figure comes from ---------- */

export type Filing = { form: string; filedAt: string; accession: string; sourceUrl: string };

export function reportedSource(company: string, what: string, filing: Filing): Source {
  return {
    role: `${company} reported`,
    lines: [what, `Form ${filing.form}, filed ${formatDate(filing.filedAt)}`, `Accession ${filing.accession}`],
    href: filing.sourceUrl,
  };
}

export function calculatedSource(company: string, how: string, filing: Filing): Source {
  return {
    role: "FinPath calculated",
    lines: [how, `From ${company}’s Form ${filing.form}, filed ${formatDate(filing.filedAt)}`, `Accession ${filing.accession}`],
    href: filing.sourceUrl,
  };
}

/** Collects a lesson's sources and gives each a short key. */
export function sourceBook(prefix = "") {
  const sources: Record<string, Source> = {};
  return {
    sources,
    add(key: string, source: Source): string {
      const id = `${prefix}${key}`;
      sources[id] = source;
      return id;
    },
  };
}

export const yearSpan = (period: { fiscalYear: number; startDate: string; endDate: string }) =>
  `FY${period.fiscalYear} (${formatDate(period.startDate)} – ${formatDate(period.endDate)})`;

const small = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
export const inWords = (count: number) => small[count] ?? String(count);
export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** "Apple Inc." → "Apple", the way the pages name companies in a sentence. */
export const shortName = (name: string) => name.replace(/,?\s+(Inc\.|Corporation)$/u, "");
/** "Apple’s", also for names that end in s. */
export const possessive = (name: string) => `${name}’s`;
