import { AnswerGate, GatedLesson, Spoiler, SpoilerNote } from "@/components/paper/answer-gate";
import {
  billionsWithSign, Block, FilingLine, Fine, KeepInMind, MoreDetail, PaperKey, Practice, Receipt, RoundingNote, StepsAsText, Table, Unavailable, type Row,
} from "@/components/paper/below";
import { Folds, LessonPage, playerProps } from "@/components/paper/lesson-page";
import { PaperLesson } from "@/components/paper/paper-lesson";
import { ProfitLearningJourney } from "@/components/profit-learning-journey";
import { ProfitMarginLearning } from "@/components/profit-margin-learning";
import { formatBillions, formatDate, formatExactUsd, formatPerHundred, unroundedGapNote } from "@/components/v3/format";
import profitContent from "@/content/profit-lessons/aapl-profit-fy2026.json";
import type { IncomeStatementLineId } from "@/lib/api";
import { loadSheet, plans } from "@/lib/lesson-scenes/build";
import { PROFIT_LINE_ORDER } from "@/lib/profit-learning";
import { buildMarginPresentation } from "@/lib/profit-margin";
import type { IncomeLessonData, IncomeResult, ReconciledIncome } from "@/lib/v3-data";

import { IncomeInWords } from "./income-in-words";

const available = (result: IncomeResult | null): ReconciledIncome | null => (result?.state === "available" ? result : null);

const period = (income: ReconciledIncome) =>
  `FY${income.statement.statement.fiscalYear} · ${formatDate(income.statement.statement.startDate)} – ${formatDate(income.statement.statement.endDate)}`;

// The reviewed filing labels are used only in the receipt for the same year,
// because they were reviewed for that filing.
const reviewedLabels = profitContent.lines as Record<IncomeStatementLineId, { reportedLabel: string }>;
const perHundred = (income: ReconciledIncome) => formatPerHundred(income.derivation.displayPercent);

function Filing({ income }: { income: ReconciledIncome }) {
  return <FilingLine company={income.company.name} when={period(income)} filing={income.statement.statement} />;
}

/** Another company's line, or plainly that nobody has checked it yet. */
const otherRow = (result: IncomeResult, row: (income: ReconciledIncome) => Row): Row =>
  result.state === "available" ? row(result) : { ev: "none", label: result.company.name, value: "Income statement not checked yet" };

/* ---------------- Lesson 4 · Profit ---------------- */

const priorYearLines: Array<[IncomeStatementLineId, string]> = [
  ["total-net-sales", "Revenue"],
  ["income-tax-provision", "Income taxes"],
  ["net-income", "Net income"],
];

export function ProfitLesson({ data }: { data: IncomeLessonData }) {
  const apple = available(data.apple);
  const prior = available(data.applePriorYear);
  const plan = plans.profit(data);
  return (
    <LessonPage
      id="profit"
      player={
        <PaperLesson
          {...playerProps("profit")}
          plan={plan}
          unavailable={<Unavailable>{data.apple?.state === "unavailable" ? data.apple.message : data.error} FinPath won’t show a guessed number.</Unavailable>}
        />
      }
    >
      <KeepInMind
        notes={[
          "Net income is what’s left after every cost, expense and tax.",
          "Profit on paper isn’t the same as cash in the bank. That’s Part 3.",
          "One year’s profit can include items that won’t happen again.",
        ]}
        lookAt={[
          "Taxes and one-off items. They can move net income in a single year.",
          "Net income next to Revenue, not on its own. That’s the next lesson.",
          "More than one year before deciding on a direction.",
        ]}
      />
      <Block title="Where the numbers come from">
        {apple ? (
          <Receipt
            title={`How we got ${formatBillions(apple.lines["net-income"])}`}
            rows={PROFIT_LINE_ORDER.map((id) => ({ ev: "reported", label: reviewedLabels[id]?.reportedLabel ?? id, value: formatExactUsd(apple.lines[id]) }))}
          >
            <Filing income={apple} />
          </Receipt>
        ) : null}
        {apple && prior ? (
          <Table
            title="Apple against its own previous year"
            head={["Line", `■ FY${apple.statement.statement.fiscalYear}`, `■ FY${prior.statement.statement.fiscalYear}`, "▲ Change"]}
            rows={priorYearLines.map(([id, label]) => [label, formatBillions(apple.lines[id]), formatBillions(prior.lines[id]), billionsWithSign(apple.lines[id] - prior.lines[id])])}
          >
            <RoundingNote>{unroundedGapNote}</RoundingNote>
            <Fine>
              Income taxes are shown next to net income because a single year’s taxes can include one-off items, so a change in net income isn’t automatically
              a change in the business.
            </Fine>
          </Table>
        ) : (
          <Unavailable>Apple’s previous year isn’t available yet, so there is no year-on-year comparison here.</Unavailable>
        )}
        {data.others.length > 0 ? (
          <Receipt
            title="Net income at other companies"
            rows={data.others.map((other) => otherRow(other, (income) => ({ ev: "reported", label: income.company.name, note: period(income), value: formatBillions(income.lines["net-income"]) })))}
          />
        ) : null}
        <PaperKey note="Income statements from each company’s annual 10-K via SEC company facts." />
      </Block>
      <Folds>
        {apple ? (
          <>
            <Practice title="Follow every dollar from Revenue to Net income"><ProfitLearningJourney incomeStatement={apple.statement} part="practice" /></Practice>
            <MoreDetail><ProfitLearningJourney incomeStatement={apple.statement} part="detail" /></MoreDetail>
          </>
        ) : null}
        {plan && apple ? <StepsAsText plan={plan}><IncomeInWords income={apple} /></StepsAsText> : null}
      </Folds>
    </LessonPage>
  );
}

/* ---------------- Lesson 5 · Net profit margin ---------------- */

export function MarginLesson({ data }: { data: IncomeLessonData }) {
  const apple = available(data.apple);
  const prior = available(data.applePriorYear);
  const plan = plans.margin(data);
  const reviewedOthers = data.others.flatMap((other) => (other.state === "available" ? [other] : []));
  return (
    <AnswerGate>
      <LessonPage
        id="net-profit-margin"
        player={
          <GatedLesson
            {...playerProps("net-profit-margin")}
            plan={plan}
            sheet={loadSheet()}
            unavailable={<Unavailable>{data.apple?.state === "unavailable" ? data.apple.message : data.error} FinPath won’t show a guessed number.</Unavailable>}
          />
        }
      >
        <KeepInMind
          notes={[
            "Keeping part of every $100 doesn’t mean that money is sitting in cash. That’s Part 3.",
            "A bigger company can still keep a smaller share of each $100.",
            "Company years can end in different months, so comparisons are close, not exact.",
          ]}
          lookAt={[
            "Companies that sell similar things. A software company and a retailer keep very different amounts.",
            "Several years, to see whether the margin is steady.",
            "What moved net income. Taxes or one-off items can shift it.",
          ]}
        />
        {apple ? <SpoilerNote>The working, last year and the other companies appear here after you cut the strip.</SpoilerNote> : null}
        <Spoiler>
          <Block title="Where the numbers come from">
            {apple ? (
              <Receipt
                title={`How we got ${perHundred(apple)}`}
                rows={[
                  { ev: "reported", label: "Net income", value: formatExactUsd(apple.derivation.netIncome) },
                  { ev: "reported", label: "÷ Revenue (total net sales)", value: formatExactUsd(apple.derivation.revenue) },
                  { ev: "calculated", label: "× $100, before rounding", value: `$${apple.derivation.verificationPercent.toFixed(3)}` },
                  { ev: "calculated", label: "Rounded to one decimal", value: perHundred(apple) },
                ]}
              >
                <Filing income={apple} />
              </Receipt>
            ) : null}
            <Receipt
              title="Kept out of every $100, last year and other companies"
              rows={[
                ...(prior ? [{ ev: "calculated" as const, label: "Apple, the year before", note: period(prior), value: perHundred(prior) }] : []),
                ...data.others.map((other) => otherRow(other, (income) => ({ ev: "calculated", label: income.company.name, note: period(income), value: perHundred(income) }))),
              ]}
            >
              {prior ? <Filing income={prior} /> : null}
              {reviewedOthers.map((income) => <Filing key={income.company.ticker} income={income} />)}
              {apple && reviewedOthers.length > 0 ? (
                <Fine>
                  Company years end in different months. Apple’s FY{apple.statement.statement.fiscalYear} ended {formatDate(apple.statement.statement.endDate)}
                  {reviewedOthers.map((other) => `; ${other.company.name}’s FY${other.statement.statement.fiscalYear} ended ${formatDate(other.statement.statement.endDate)}`).join("")}.
                </Fine>
              ) : null}
            </Receipt>
            <PaperKey note="Income statements from each company’s annual 10-K via SEC company facts. Margins are calculated by FinPath." />
          </Block>
          <Folds>
            {apple ? (
              <>
                <Practice title="Put net income on a $100 ruler">
                  <ProfitMarginLearning derivation={apple.derivation} incomeStatement={apple.statement} part="practice" presentation={buildMarginPresentation(apple.derivation)} />
                </Practice>
                <MoreDetail>
                  <ProfitMarginLearning derivation={apple.derivation} incomeStatement={apple.statement} part="detail" presentation={buildMarginPresentation(apple.derivation)} />
                  <p>{apple.marginEvidence.calculation.roundingNote}</p>
                </MoreDetail>
              </>
            ) : null}
            {plan ? <StepsAsText plan={plan} /> : null}
          </Folds>
        </Spoiler>
      </LessonPage>
    </AnswerGate>
  );
}
