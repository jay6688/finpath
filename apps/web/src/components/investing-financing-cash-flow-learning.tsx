"use client";

import { useState, type FormEvent } from "react";

import {
  CashActivityLineBar,
  CashActivityTrace,
} from "@/components/cash-activity-trace";
import { EvidenceInspector } from "@/components/evidence-inspector";
import { roundedSumNote } from "@/components/v3/format";
import { shortCompanyName } from "@/components/v3/format";
import { useLearningProgress } from "@/components/learning-progress-provider";
import { cashLessonContent, lineCopyFor } from "@/content/cash-flow-lessons";
import type { CashFlowStatementLineId, CompanyCashFlowStatement } from "@/lib/api";
import type { CashActivityPresentation } from "@/lib/cash-flow-learning";
import {
  buildReportedEvidence,
  buildReviewedPresentation,
  reportedFactFromStatementLine,
  type FinancialStatementLineId,
} from "@/lib/evidence";

import styles from "./investing-financing-cash-flow-learning.module.css";

type Props = {
  cashFlowStatement: CompanyCashFlowStatement;
  presentation: CashActivityPresentation;
};
const exactBillions = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function formatSignedBillions(value: number): string {
  const sign = value < 0 ? "−" : value > 0 ? "+" : "";
  return `${sign}${exactBillions.format(Math.abs(value) / 1_000_000_000)}B`;
}

export function InvestingFinancingCashFlowLearning({ cashFlowStatement,
  presentation, part }: Props & {
  /** undefined = full V2 lesson; V3 places "practice" and "detail" separately. */
  part?: "practice" | "detail";
}) {
  const showPractice = part !== "detail";
  const showDetail = part !== "practice";
  const { markExplored } = useLearningProgress();
  const { statement, dataStatus } = cashFlowStatement;
  const lessonContent = cashLessonContent(cashFlowStatement.company.ticker).activity;
  const companyName = shortCompanyName(cashFlowStatement.company.name);
  const reviewedLabels = Object.fromEntries(
    Object.entries(lessonContent.lines).map(([id, copy]) => [id, copy.reportedLabel]),
  ) as Partial<Record<FinancialStatementLineId, string>>;
  const [selectedLineId, setSelectedLineId] =
    useState<CashFlowStatementLineId | null>(null);
  const [finalChoice, setFinalChoice] = useState<string | null>(null);
  const [reviewedFinalChoice, setReviewedFinalChoice] = useState<string | null>(null);

  const reviewedNetChange = buildReviewedPresentation({
    statement,
    content: {
      fiscalYear: lessonContent.fiscalYear,
      startDate: lessonContent.startDate,
      endDate: lessonContent.endDate,
      form: lessonContent.form as "10-K",
      filedAt: lessonContent.filedAt,
      accession: lessonContent.accession,
      statementName: lessonContent.verification.statementName,
      labels: reviewedLabels,
    },
    lineId: "net-change-in-cash",
    contextLineIds: [
      "cash-generated-by-operating-activities",
      "cash-generated-by-investing-activities",
      "cash-used-in-financing-activities",
      ...(presentation.exchangeRates ? (["effect-of-exchange-rates"] as const) : []),
      "net-change-in-cash",
    ],
  });
  const netChangeEvidence = buildReportedEvidence({
    metric: { id: "net-change-in-cash", label: "Net change in cash" },
    company: cashFlowStatement.company,
    currency: statement.currency,
    fact: reportedFactFromStatementLine(statement, "net-change-in-cash"),
    dataStatus,
    reviewedPresentation: reviewedNetChange,
  });

  function reviewFinalQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!finalChoice) return;
    setReviewedFinalChoice(finalChoice);
    markExplored(["investing-financing-cash-flow"]);
  }

  return (
    <section
      aria-labelledby={part === undefined ? "cash-activity-lesson-title" : undefined}
      className={styles.lesson}
      id={part === "detail" ? undefined : "investing-financing-cash-flow-lesson"}
    >
      {showDetail ? (
      <>
      <header className={styles.introduction}>
        <p className="eyebrow">Cash Flow Statement · three activity sections</p>
        <h2 id="cash-activity-lesson-title">{lessonContent.title}</h2>
        <p>{lessonContent.introduction}</p>
        <p className={styles.period}>
          FY{statement.fiscalYear} · {statement.currency} · year ended{" "}
          {statement.endDate} · filed {statement.filedAt} ·{" "}
          <a href={statement.sourceUrl} rel="noreferrer" target="_blank">
            SEC {statement.form} ↗
          </a>
        </p>
      </header>
      </>
      ) : null}

      {showPractice ? (
      <>
      <CashActivityTrace
        content={lessonContent}
        view={part === undefined ? "full" : "lines"}
        onSelect={setSelectedLineId}
        presentation={presentation}
        selectedLineId={selectedLineId}
      />
      </>
      ) : null}

      {showDetail ? (
      <>
      <aside className={styles.boundaries} aria-labelledby="cash-activity-boundaries">
        <p className="eyebrow" id="cash-activity-boundaries">Read the signs carefully</p>
        <p><strong>Direction is not quality.</strong> {lessonContent.signBoundary}</p>
        <p><strong>Reported and FinPath’s layout.</strong> {lessonContent.presentationBoundary}</p>
        <p>{lessonContent.remainingBoundary}</p>
        <p><strong>Reported change boundary.</strong> {lessonContent.fxBoundary}</p>
      </aside>
      </>
      ) : null}

      {showDetail ? (
      <>
      {part === "detail" ? (
      <CashActivityTrace
        content={lessonContent}
        view="totals"
        onSelect={setSelectedLineId}
        presentation={presentation}
        selectedLineId={selectedLineId}
      />
      ) : null}
      <details className={styles.fullLines}>
        <summary>See all Investing and Financing lines</summary>
        <div>
          <p>
            {companyName}-reported lines · FY{statement.fiscalYear} · USD billions. Each
            line uses the same scale, sized against the largest line. The section totals
            keep the scale above.
          </p>
          {presentation.activities.slice(1).map((activity) => (
            <section key={activity.id}>
              <h3>{activity.id === "investing" ? "Investing" : "Financing"}</h3>
              <dl>
                {activity.lines.map((line) => (
                  <div data-role={line.role} key={line.id}>
                    <dt>
                      <strong>{lineCopyFor(lessonContent, line.id).reportedLabel}</strong>
                      <small>{lineCopyFor(lessonContent, line.id).helper}</small>
                      <CashActivityLineBar line={line} />
                    </dt>
                    <dd>{formatSignedBillions(line.amount)}</dd>
                  </div>
                ))}
                <div className={styles.sectionTotal}>
                  <dt>
                    {activity.id === "investing"
                      ? lineCopyFor(lessonContent, "cash-generated-by-investing-activities").reportedLabel
                      : lineCopyFor(lessonContent, "cash-used-in-financing-activities").reportedLabel}
                  </dt>
                  <dd>{formatSignedBillions(activity.amount)}</dd>
                </div>
              </dl>
            </section>
          ))}
          <p data-rounding-note="">{roundedSumNote}</p>
          <p>{lessonContent.verification.unitNote}</p>
          <a href={lessonContent.sources[0].url} rel="noreferrer" target="_blank">
            Open the filed statement ↗
          </a>
        </div>
      </details>
      </>
      ) : null}

      {showPractice ? (
      <>
      <section className={styles.application} aria-labelledby="cash-activity-check">
        <p className="eyebrow">One final classification</p>
        <form onSubmit={reviewFinalQuestion}>
          <fieldset>
            <legend id="cash-activity-check">{lessonContent.finalQuestion.prompt}</legend>
            <p>{lessonContent.finalQuestion.hint}</p>
            <div className={styles.choices}>
              {lessonContent.finalQuestion.choices.map((choice) => (
                <label key={choice.id}>
                  <input
                    checked={finalChoice === choice.id}
                    name="ppe-and-share-repurchases"
                    onChange={() => {
                      setFinalChoice(choice.id);
                      setReviewedFinalChoice(null);
                    }}
                    type="radio"
                    value={choice.id}
                  />
                  <span>{choice.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <button disabled={!finalChoice} type="submit">Check my reasoning</button>
        </form>
        {reviewedFinalChoice ? (
          <p aria-live="polite" className={styles.feedback} role="status">
            {reviewedFinalChoice === lessonContent.finalQuestion.supportedChoiceId
              ? lessonContent.finalQuestion.supportedFeedback
              : lessonContent.finalQuestion.unsupportedFeedback}
          </p>
        ) : null}
      </section>
      </>
      ) : null}

      {(part === "detail" || (part === undefined && reviewedFinalChoice)) ? (
        <EvidenceInspector evidence={netChangeEvidence} id="cash-change-evidence" />
      ) : null}

      {showDetail ? (
      <>
      <aside className={styles.limitation} aria-labelledby="cash-activity-limit">
        <p className="eyebrow" id="cash-activity-limit">What this can’t tell you</p>
        <p>
          This classification and reconciliation do not tell you whether {companyName} is a
          good investment. They do not replace analysis of strategy, sustainability,
          valuation, or the reasons behind each cash movement.
        </p>
      </aside>
      </>
      ) : null}

      {showDetail ? (
      <>
      <p className={styles.retrievedNote}>
        Retrieved{" "}
        {new Date(dataStatus.retrievedAt).toLocaleString("en-MY", {
          timeZone: "Asia/Kuala_Lumpur",
        })}
        {dataStatus.state === "stale"
          ? " · SEC was unavailable, so FinPath is showing the last known public filing data."
          : ""}
      </p>
      </>
      ) : null}
    </section>
  );
}
