// The five completed checkup lines, in one place. The last lesson of each part
// writes its line with these functions, the printed sheet shows the same line,
// and lesson 15 repeats exactly the same words. One fact per line, about 30
// words at most; no judgement words.
import { formatBillions, formatDate, formatPerHundred } from "../../components/v3/format.ts";
import type { PositionEntry } from "@/lib/v3-data-b";
import { nonCurrentSecuritiesBasis } from "../balance-sheet-learning.ts";
import type { Rich } from "./types.ts";
import { billions, figure, live, say, shortName } from "./write.ts";

type AvailablePosition = Extract<PositionEntry, { state: "available" }>;

/**
 * Line 1 (lesson 3): how it gets paid, how big, and which way it moved.
 * `growthPercent` is the FinPath year-over-year change; null when there is no
 * reviewed earlier year, and then the line says nothing about direction.
 */
export function businessLine(
  line: { opener: string; revenue: number; fiscalYear: number; growthPercent: number | null },
  sources: { revenue?: string; growth?: string } = {},
): Rich {
  const start = say`${line.opener}; sales reached ${billions(line.revenue, "reported", sources.revenue)} in FY${String(line.fiscalYear)}`;
  if (line.growthPercent === null) return say`${start}.`;
  const rounded = Math.round(Math.abs(line.growthPercent) * 10) / 10;
  if (rounded === 0) return say`${start}, about the same as the year before.`;
  return say`${start}, ${line.growthPercent > 0 ? "up" : "down"} ${figure(`${rounded.toFixed(1)}%`, "calculated", sources.growth)}.`;
}

/** Line 2 (lesson 5): per $100 of sales kept, against the year before when reviewed. */
export function marginLine(
  line: { name: string; fiscalYear: number; percent: number; priorPercent: number | null },
  sources: { now?: string; prior?: string } = {},
): Rich {
  const start = say`In FY${String(line.fiscalYear)}, ${shortName(line.name)} kept about ${figure(formatPerHundred(line.percent), "calculated", sources.now)} of every $100 in sales`;
  return line.priorPercent === null
    ? say`${start}.`
    : say`${start}, compared with ${figure(formatPerHundred(line.priorPercent), "calculated", sources.prior)} the year before.`;
}

/** Line 3 (lesson 8): cash from operations next to net income, same year. */
export function operatingLine(
  line: { name: string; fiscalYear: number; operatingCashFlow: number; netIncome: number },
  sources: { cash?: string; netIncome?: string } = {},
): Rich {
  return say`In FY${String(line.fiscalYear)}, ${shortName(line.name)}’s day-to-day operations brought in ${billions(line.operatingCashFlow, "reported", sources.cash)} of cash, compared with net income of ${billions(line.netIncome, "reported", sources.netIncome)}.`;
}

/** Lesson 10: cash and securities against borrowings, one sentence. */
export function cashBorrowLine(entry: AvailablePosition, sources: { held?: string; borrowed?: string } = {}): Rich {
  const p = entry.cashDebt;
  const name = shortName(entry.company.name);
  const borrowed = billions(p.borrowingPosition.amount, "calculated", sources.borrowed);
  if (p.cashAndSecuritiesStatus === "calculated" && p.cashAndSecuritiesPosition) {
    return say`${name} held ${billions(p.cashAndSecuritiesPosition.amount, "calculated", sources.held)} in cash and securities against ${borrowed} in borrowings.`;
  }
  const gap = p.cashAndSecuritiesStatus === "no-reviewed-securities" ? "" : " (a securities total isn’t available)";
  return say`${name} held ${billions(p.cashPosition.amount, "reported", sources.held)} in cash${gap} against ${borrowed} in borrowings.`;
}

/** Line 4 (lesson 11): the one position fact, with the longer-dated share stated. */
export function positionLine(entry: AvailablePosition, sources: { held?: string; borrowed?: string; longer?: string } = {}): Rich {
  const p = entry.cashDebt;
  const longer =
    p.cashAndSecuritiesStatus === "calculated"
      ? p.securityPositions.filter((item) => item.horizon === "non-current").reduce((sum, item) => sum + item.amount, 0)
      : 0;
  const start = say`On ${formatDate(p.asOfDate)}, ${cashBorrowLine(entry, sources)}`;
  if (longer <= 0) return start;
  const basis = nonCurrentSecuritiesBasis(entry.company.ticker);
  return say`${start} ${figure(formatBillions(longer), "reported", sources.longer)} of the securities ${basis ? "mature in more than a year" : "are classified as non-current"}.`;
}

/** Line 5 (lesson 14): the learner's own price against one year of diluted EPS. */
export function peLine(line: { name: string; fiscalYear: number }): Rich {
  return say`At ${live("price", "yours")} a share — a price I chose — that would be ${live("ratio", "calculated")} times ${line.name}’s FY${String(line.fiscalYear)} diluted EPS.`;
}
