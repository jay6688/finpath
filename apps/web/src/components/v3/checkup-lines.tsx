// The completed checkup lines, in one place. Each Part's last lesson writes its
// line with these components, and lesson 15 repeats exactly the same words.
// One fact per line, about 30 words at most; no judgement words.
import type { CapstoneData } from "@/lib/capstone-data";
import { nonCurrentSecuritiesBasis } from "@/lib/balance-sheet-learning";
import type { ReconciledIncome } from "@/lib/v3-data";
import type { PositionEntry } from "@/lib/v3-data-b";

import { formatBillions, formatDate, formatPerHundred } from "./format";
import { InlineNum, shortCompanyName } from "./ui";

type AvailablePosition = Extract<PositionEntry, { state: "available" }>;

/**
 * Line 1 (lesson 3): how it gets paid, how big, and which way it moved.
 * `growthPercent` is the FinPath year-over-year change; null when there is no
 * reviewed earlier year, and then the line says nothing about direction.
 */
export function BusinessLine({
  opener,
  revenue,
  fiscalYear,
  growthPercent,
}: {
  opener: string;
  revenue: number;
  fiscalYear: number;
  growthPercent: number | null;
}) {
  const rounded = growthPercent === null ? null : Math.round(Math.abs(growthPercent) * 10) / 10;
  return (
    <>
      {opener}; sales reached <InlineNum kind="reported">{formatBillions(revenue)}</InlineNum> in FY{fiscalYear}
      {growthPercent === null || rounded === null ? null : rounded === 0 ? (
        <>, about the same as the year before</>
      ) : (
        <>
          , {growthPercent > 0 ? "up" : "down"} <InlineNum kind="calculated">{`${rounded.toFixed(1)}%`}</InlineNum>
        </>
      )}
      .
    </>
  );
}

export const perHundred = (income: ReconciledIncome) => formatPerHundred(income.derivation.displayPercent);

/** Line 2 (lesson 5): per $100 of sales kept, against the year before when reviewed. */
export function MarginLine({ income, prior }: { income: ReconciledIncome; prior: ReconciledIncome | null }) {
  return (
    <>
      In FY{income.statement.statement.fiscalYear}, {shortCompanyName(income.company.name)} kept about{" "}
      <InlineNum kind="calculated">{perHundred(income)}</InlineNum> of every $100 in sales
      {prior ? (
        <>
          , compared with <InlineNum kind="calculated">{perHundred(prior)}</InlineNum> the year before
        </>
      ) : null}
      .
    </>
  );
}

/** Line 3 (lesson 8): cash from operations next to net income, same year. */
export function OperatingClause({ data }: { data: CapstoneData }) {
  return (
    <>
      In FY{data.filing.fiscalYear}, {shortCompanyName(data.company.name)}’s day-to-day operations brought in{" "}
      <InlineNum kind="reported">{formatBillions(data.cash.operatingCashFlow.reportedFact.value)}</InlineNum> of cash, compared with
      net income of <InlineNum kind="reported">{formatBillions(data.performance.netIncome.reportedFact.value)}</InlineNum>.
    </>
  );
}

/** Lesson 10 draft: cash and securities against borrowings, one sentence. */
export function CashBorrowDraft({ entry }: { entry: AvailablePosition }) {
  const p = entry.cashDebt;
  const name = shortCompanyName(entry.company.name);
  const borrowings = <InlineNum kind="calculated">{formatBillions(p.borrowingPosition.amount)}</InlineNum>;
  if (p.cashAndSecuritiesStatus === "calculated" && p.cashAndSecuritiesPosition) {
    return (
      <>
        {name} held <InlineNum kind="calculated">{formatBillions(p.cashAndSecuritiesPosition.amount)}</InlineNum> in cash and
        securities against {borrowings} in borrowings.
      </>
    );
  }
  return (
    <>
      {name} held <InlineNum kind="reported">{formatBillions(p.cashPosition.amount)}</InlineNum> in cash
      {p.cashAndSecuritiesStatus === "no-reviewed-securities" ? "" : " (a securities total isn’t available)"} against {borrowings} in
      borrowings.
    </>
  );
}

/** Line 4 (lesson 11): the one position fact, with the longer-dated share stated. */
export function PositionLine({ entry }: { entry: AvailablePosition }) {
  const p = entry.cashDebt;
  const longer =
    p.cashAndSecuritiesStatus === "calculated"
      ? p.securityPositions.filter((item) => item.horizon === "non-current").reduce((sum, item) => sum + item.amount, 0)
      : 0;
  const basis = nonCurrentSecuritiesBasis(entry.company.ticker);
  return (
    <>
      On {formatDate(p.asOfDate)}, <CashBorrowDraft entry={entry} />
      {longer > 0 ? (
        <>
          {" "}
          <InlineNum kind="reported">{formatBillions(longer)}</InlineNum> of the securities{" "}
          {basis ? "mature in more than a year" : "are classified as non-current"}.
        </>
      ) : null}
    </>
  );
}

/** Line 5 (lesson 14): the learner's own price against one year of diluted EPS. */
export function PeLine({
  name,
  fiscalYear,
  price,
  ratio,
}: {
  name: string;
  fiscalYear: number;
  /** Normalized learner price, e.g. "250.00". */
  price: string;
  /** Display ratio, e.g. "33.51×". */
  ratio: string;
}) {
  return (
    <>
      At <InlineNum kind="yours">{`$${price.replace(/\.00$/u, "")}`}</InlineNum> a share — a price I chose — that would be{" "}
      <InlineNum kind="calculated">{ratio.replace("×", "")}</InlineNum> times {name}’s FY{fiscalYear} diluted EPS.
    </>
  );
}
