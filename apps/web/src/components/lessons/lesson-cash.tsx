import type { ReactNode } from "react";

import { FreeCashFlowLearning } from "@/components/free-cash-flow-learning";
import { InvestingFinancingCashFlowLearning } from "@/components/investing-financing-cash-flow-learning";
import { OperatingCashFlowLearning } from "@/components/operating-cash-flow-learning";
import { Block, FilingLine, Fine, KeepInMind, MoreDetail, PaperKey, Practice, Receipt, RoundingNote, StepsAsText, Unavailable } from "@/components/paper/below";
import { CompanySwitch } from "@/components/paper/company-choice";
import { Folds, LessonPage, playerProps } from "@/components/paper/lesson-page";
import { PaperLesson } from "@/components/paper/paper-lesson";
import { company10K, formatBillions, formatDate, formatExactUsd, formatSignedBillions, unroundedGapNote, shortCompanyName } from "@/components/v3/format";
import { cashLessonContent } from "@/content/cash-flow-lessons";
import type { CashChain } from "@/lib/cash-chain";
import type { CashActivityPresentation, FreeCashFlowPresentation } from "@/lib/cash-flow-learning";
import type { ReportedEvidence } from "@/lib/evidence";
import { getLesson, type ConceptId } from "@/lib/lesson-catalog";
import { loadSheet, plans } from "@/lib/lesson-scenes/build";
import type { CheckupSheet, LessonPlan } from "@/lib/lesson-scenes/types";
import type { OperatingCashFlowPresentation } from "@/lib/operating-cash-flow";
import type { CashLessonData } from "@/lib/v3-data-b";

const value = (evidence: ReportedEvidence) => evidence.reportedFact.value;

/** The company this page shows; Apple when nothing could be loaded. */
const pageCompany = (data: CashLessonData<unknown>) => shortCompanyName(data.selected?.name ?? "Apple");
const chainOf = (data: CashLessonData<unknown>) => (data.chain.state === "available" ? data.chain.data : null);

function Filing({ chain }: { chain: CashChain }) {
  const { filing } = chain;
  return <FilingLine company={chain.company.name} when={`FY${filing.fiscalYear} · ${formatDate(filing.startDate)} – ${formatDate(filing.endDate)}`} filing={filing} />;
}

/** Where this page's statement came from, including lines Company Facts leaves out. */
function sourceNote(data: CashLessonData<unknown>, statements: string): string {
  const ownTags =
    data.lesson.state === "available" &&
    data.lesson.statement.statement.sections.some((section) => section.lines.some((line) => (line.taxonomy ?? "us-gaap") !== "us-gaap"));
  return `${statements} from ${company10K(pageCompany(data), chainOf(data)?.filing.fiscalYear ?? null)} via SEC company facts${
    ownTags ? "; a few lines come from the data file inside the same filing" : ""
  }.`;
}

/** What lessons 6 to 8 share: the switch, the message without data, and who has no statement yet. */
function CashPage({
  id,
  data,
  plan,
  sheet,
  children,
}: {
  id: ConceptId;
  data: CashLessonData<unknown>;
  plan: LessonPlan | null;
  sheet?: Promise<CheckupSheet>;
  children: ReactNode;
}) {
  const why = data.chain.state === "unavailable" ? data.chain.message : data.lesson.state === "unavailable" ? data.lesson.message : "";
  return (
    <LessonPage
      id={id}
      player={
        <PaperLesson
          {...playerProps(id)}
          plan={plan}
          sheet={sheet}
          switcher={data.selected ? <CompanySwitch companies={data.companies} selected={data.selected} href={getLesson(id).href} /> : undefined}
          unavailable={<Unavailable>{why} FinPath won’t show a guessed number.</Unavailable>}
        />
      }
    >
      {children}
    </LessonPage>
  );
}

function NotReviewed({ data }: { data: CashLessonData<unknown> }) {
  return data.notReviewed.map((company) => (
    <Fine key={company.ticker}>FinPath hasn’t checked {shortCompanyName(company.name)}’s cash flow statement yet.</Fine>
  ));
}

/* ---------------- Lesson 6 · Operating cash flow ---------------- */

export function OperatingCashLesson({ data }: { data: CashLessonData<OperatingCashFlowPresentation> }) {
  const chain = chainOf(data);
  const plan = plans.operatingCash(data);
  const cash = chain ? value(chain.cash.operatingCashFlow) : 0;
  const profit = chain ? value(chain.netIncome) : 0;
  return (
    <CashPage id="operating-cash-flow" data={data} plan={plan}>
      <KeepInMind
        notes={[
          "Net income counts what was earned; operating cash flow counts cash that actually moved.",
          "The two can be close in one year and far apart in another.",
          "Operating cash flow is before spending on investments. That comes next.",
        ]}
        lookAt={[
          "Whether cash from operations stays close to net income over several years.",
          "Big one-off items that move one but not the other.",
          "What the company did with the cash. That’s the next lesson.",
        ]}
      />
      <Block title="Where the numbers come from">
        {chain ? (
          <Receipt
            title="Cash from operations next to net income, same year"
            rows={[
              {
                ev: "reported",
                label: cashLessonContent(chain.company.ticker).operating.lines["cash-generated-by-operating-activities"]?.reportedLabel ?? "Operating cash flow",
                note: `${formatBillions(cash)}, before investing and financing`,
                value: formatExactUsd(cash),
              },
              { ev: "reported", label: "Net income", note: formatBillions(profit), value: formatExactUsd(profit) },
              { ev: "calculated", label: "The gap", value: formatBillions(Math.abs(profit - cash)) },
            ]}
          >
            <RoundingNote>{unroundedGapNote}</RoundingNote>
            <Fine>
              {pageCompany(data)}’s cash flow statement shows the adjustments between the two. “Practice more” walks through them line by line.
            </Fine>
            <Filing chain={chain} />
          </Receipt>
        ) : null}
        <NotReviewed data={data} />
        <PaperKey note={sourceNote(data, "Cash flow and income statements")} />
      </Block>
      <Folds>
        {data.lesson.state === "available" ? (
          <>
            <Practice title="Walk from net income to cash">
              <OperatingCashFlowLearning cashFlowStatement={data.lesson.statement} part="practice" presentation={data.lesson.presentation} />
            </Practice>
            <MoreDetail>
              <OperatingCashFlowLearning cashFlowStatement={data.lesson.statement} part="detail" presentation={data.lesson.presentation} />
            </MoreDetail>
          </>
        ) : null}
        {plan ? <StepsAsText plan={plan} /> : null}
      </Folds>
    </CashPage>
  );
}

/* ---------------- Lesson 7 · Investing and financing ---------------- */

export function ActivityLesson({ data }: { data: CashLessonData<CashActivityPresentation> }) {
  const chain = chainOf(data);
  const plan = plans.activity(data);
  const evidence = chain?.cash.activityEvidence;
  const exchangeRates = chain?.exchangeRateEffect ? value(chain.exchangeRateEffect) : null;
  const together = evidence ? value(evidence.operating) + value(evidence.investing) + value(evidence.financing) : 0;
  return (
    <CashPage id="investing-financing-cash-flow" data={data} plan={plan}>
      <KeepInMind
        notes={[
          "Investing can bring cash in, for example when investments are sold or mature.",
          "Financing includes paying shareholders and repaying or raising debt.",
          "A fall in cash isn’t automatically bad, and a rise isn’t automatically good.",
        ]}
        lookAt={[
          "Which specific lines drove investing and financing, not just the totals.",
          "Whether the same pattern repeats over several years.",
          "Cash returned to shareholders versus cash invested in the business.",
        ]}
      />
      <Block title="Where the numbers come from">
        {chain && evidence ? (
          <Receipt
            title={exchangeRates === null ? "Three activities add up to the change in cash" : "Three activities and exchange rates add up to the change in cash"}
            rows={[
              ...(
                [
                  ["Operating activities", value(evidence.operating)],
                  ["Investing activities", value(evidence.investing)],
                  ["Financing activities", value(evidence.financing)],
                ] as const
              ).map(([label, amount]) => ({
                ev: "reported" as const,
                label,
                note: `${formatBillions(amount)}, cash ${amount >= 0 ? "came in" : "went out"}`,
                value: formatExactUsd(amount),
              })),
              ...(exchangeRates === null
                ? []
                : [
                    { ev: "calculated" as const, label: "= The three activities together", note: formatSignedBillions(together), value: formatExactUsd(together) },
                    { ev: "reported" as const, label: "Effect of exchange rates", note: `${formatSignedBillions(exchangeRates)}, a change in value`, value: formatExactUsd(exchangeRates) },
                  ]),
              {
                ev: "reported",
                label: "= Change in cash",
                note: formatSignedBillions(value(evidence.reportedChange)),
                value: formatExactUsd(value(evidence.reportedChange)),
              },
            ]}
          >
            <Fine>The sign says whether cash came in (+) or went out (−). FinPath checks that the lines match the reported change exactly.</Fine>
            {exchangeRates === null ? null : (
              <Fine>
                Exchange rates change the dollar value of cash held in other currencies. That is a change in value, not money coming in or going out, so it
                isn’t one of the three.
              </Fine>
            )}
            <Filing chain={chain} />
          </Receipt>
        ) : null}
        <NotReviewed data={data} />
        <PaperKey note={sourceNote(data, "Cash flow statement")} />
      </Block>
      <Folds>
        {data.lesson.state === "available" ? (
          <>
            <Practice title="Follow each activity into the year’s change in cash">
              <InvestingFinancingCashFlowLearning cashFlowStatement={data.lesson.statement} part="practice" presentation={data.lesson.presentation} />
            </Practice>
            <MoreDetail>
              <InvestingFinancingCashFlowLearning cashFlowStatement={data.lesson.statement} part="detail" presentation={data.lesson.presentation} />
            </MoreDetail>
          </>
        ) : null}
        {plan ? <StepsAsText plan={plan} /> : null}
      </Folds>
    </CashPage>
  );
}

/* ---------------- Lesson 8 · Free cash flow ---------------- */

export function FreeCashLesson({ data }: { data: CashLessonData<FreeCashFlowPresentation> }) {
  const chain = chainOf(data);
  const plan = plans.freeCash(data);
  const calculation = chain?.cash.freeCashFlow.calculation;
  const [cashInput, equipmentInput] = chain?.cash.freeCashFlow.inputs ?? [];
  return (
    <CashPage id="free-cash-flow" data={data} plan={plan} sheet={loadSheet()}>
      <KeepInMind
        notes={[
          `Free cash flow is a FinPath calculation, not a line ${pageCompany(data)} reports.`,
          "Companies and analysts define free cash flow in slightly different ways.",
          "One year’s free cash flow can swing with unusual spending.",
        ]}
        lookAt={[
          "Free cash flow over several years, not just one.",
          "Whether spending on property and equipment is unusually high or low this year.",
          "How the company used free cash flow: investing, paying shareholders or repaying debt.",
        ]}
      />
      <Block title="Where the numbers come from">
        {chain && calculation && cashInput && equipmentInput ? (
          <Receipt
            title={`How we got ${formatBillions(calculation.exactResult)}`}
            rows={[
              { ev: "reported", label: cashInput.metric.label, value: formatExactUsd(value(cashInput)) },
              { ev: "reported", label: `− ${equipmentInput.metric.label}`, value: formatExactUsd(value(equipmentInput)) },
              { ev: "calculated", label: "= Free cash flow", value: formatExactUsd(calculation.exactResult) },
              { ev: "reported", label: "Net income, same year", note: formatBillions(value(chain.netIncome)), value: formatExactUsd(value(chain.netIncome)) },
            ]}
          >
            {calculation.type === "difference-amount" ? <Fine>{calculation.definitionNote}</Fine> : null}
            <Filing chain={chain} />
          </Receipt>
        ) : null}
        <NotReviewed data={data} />
        <PaperKey note={`${sourceNote(data, "Cash flow statement")} Free cash flow is calculated by FinPath.`} />
      </Block>
      <Folds>
        {data.lesson.state === "available" ? (
          <>
            <Practice title="Build free cash flow from its two inputs">
              <FreeCashFlowLearning cashFlowStatement={data.lesson.statement} part="practice" presentation={data.lesson.presentation} />
            </Practice>
            <MoreDetail>
              <FreeCashFlowLearning cashFlowStatement={data.lesson.statement} part="detail" presentation={data.lesson.presentation} />
            </MoreDetail>
          </>
        ) : null}
        {plan ? <StepsAsText plan={plan} /> : null}
      </Folds>
    </CashPage>
  );
}
