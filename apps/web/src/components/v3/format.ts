// Presentation formatting only. Scaling a reported value for display does not
// change its evidence class; exact values stay available next to the scaled one.

const exact = new Intl.NumberFormat("en-US");
const oneDecimal = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const twoDecimals = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const sign = (value: number) => (value < 0 ? "−" : "");

export function formatExactUsd(value: number): string {
  return `${sign(value)}$${exact.format(Math.abs(value))}`;
}

export function formatExactCount(value: number): string {
  return exact.format(value);
}

export function formatBillions(value: number, digits: 1 | 2 = 1): string {
  const formatter = digits === 1 ? oneDecimal : twoDecimals;
  return `${sign(value)}$${formatter.format(Math.abs(value) / 1_000_000_000)}B`;
}

/** Share counts in the body, one decimal like other amounts; exact counts sit in receipts. */
export function formatShareBillions(value: number): string {
  return `${oneDecimal.format(value / 1_000_000_000)}B`;
}

export function formatDate(iso: string): string {
  const [year, month, day] = iso.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export const dataStateLabel = {
  live: "Live from SEC",
  cached: "Cached SEC copy",
  stale: "Stale SEC copy",
} as const;

export const peCaveats = [
  "The price is yours. It is not a live or reported market price.",
  "The result is not Apple-reported, and it is not a current, TTM or forward P/E.",
  "A higher multiple is not automatically expensive; a lower one is not automatically cheap.",
  "If the price doubles while EPS stays fixed, the P/E doubles.",
  "Zero EPS makes P/E undefined. Negative EPS is never shown as a positive multiple.",
] as const;

export const capabilityLabels = {
  revenue: "Revenue",
  revenueGrowth: "Growth",
  incomeStatement: "Income statement",
  cashFlow: "Cash flow",
  balanceSheet: "Balance sheet",
  cashDebt: "Cash & debt",
  threeStatements: "3 statements",
  earningsPerShare: "EPS",
  sharesOutstanding: "Shares",
} as const;

/**
 * Gaps are worked out from the exact amounts and rounded once, for display, so
 * "$132.4B − $98.7B" can read as $33.8B. This note sits next to every such gap.
 */
export const unroundedGapNote = "Figures are rounded; the difference uses unrounded reported values.";

/**
 * For figures that add up to a total also on screen: "$158.1B + $1.2B" can sit
 * beside $159.2B. Put data-rounding-note on the element that shows either note;
 * tests/browser/rounding.spec.mjs fails when figures don't add up and none is there.
 */
export const roundedSumNote = "Each figure is rounded on its own, so they may not add up exactly.";
/** The same, beside a difference the learner can check in their head. */
export const roundedGapNote = "Each figure is rounded on its own, so the difference may not match exactly.";

/** Dollars kept out of every $100 of sales, one decimal: 26.9 → "$26.9". */
export function formatPerHundred(value: number): string {
  return `${sign(value)}$${oneDecimal.format(Math.abs(value))}`;
}

/** A learner's whole-dollar guess out of $100: "$40". */
export function formatWholeDollars(value: number): string {
  return `$${Math.round(value)}`;
}

/** A signed amount in billions with an explicit "+" for inflows: "+$15.2B", "−$120.7B". */
export function formatSignedBillions(value: number): string {
  return value > 0 ? `+${formatBillions(value)}` : formatBillions(value);
}

/** "Microsoft’s FY2026 10-K"; without loaded data it names no year instead of guessing one. */
export function company10K(shortName: string, fiscalYear: number | null | undefined): string {
  return fiscalYear ? `${shortName}’s FY${fiscalYear} 10-K` : `${shortName}’s annual 10-K`;
}

export const apple10K = (fiscalYear: number | null | undefined) => company10K("Apple", fiscalYear);

/** "Apple Inc." → "Apple", for running text. */
export const shortCompanyName = (name: string) => name.replace(/,?\s+(Inc\.|Corporation)$/u, "");
