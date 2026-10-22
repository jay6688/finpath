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

export function formatShareBillions(value: number): string {
  return `${twoDecimals.format(value / 1_000_000_000)}B`;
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
