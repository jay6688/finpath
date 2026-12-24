import type { CSSProperties } from "react";

import { lineCopyFor, type CashActivityContent } from "@/content/cash-flow-lessons";
import type { CashFlowSectionId, CashFlowStatementLineId } from "@/lib/api";
import type {
  CashActivityPresentation,
  CashActivityPresentationLine,
} from "@/lib/cash-flow-learning";
import { cashFlowProfile } from "@/lib/cash-flow-profiles";

import styles from "./cash-activity-trace.module.css";

type Props = {
  /** The company's reviewed text and line labels. */
  content: CashActivityContent;
  onSelect: (lineId: CashFlowStatementLineId) => void;
  presentation: CashActivityPresentation;
  selectedLineId: CashFlowStatementLineId | null;
  /**
   * "full" (V2) shows everything. V3 shows the activity totals and balance
   * bridge in its own skeleton, so it places "lines" in practice and keeps
   * "totals" under More detail.
   */
  view?: "full" | "lines" | "totals";
};

const activityLabels: Record<CashFlowSectionId, string> = {
  operating: "Operating",
  investing: "Investing",
  financing: "Financing",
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

function formatBillions(value: number): string {
  return `${exactBillions.format(Math.abs(value) / 1_000_000_000)}B`;
}

function directionLabel(direction: "inflow" | "outflow" | "none"): string {
  if (direction === "inflow") return "net cash inflow";
  if (direction === "outflow") return "net cash outflow";
  return "no net cash movement";
}

function quantitativeStyle(magnitudePercent: number): CSSProperties {
  return { "--activity-magnitude": magnitudePercent } as CSSProperties;
}

export function CashActivityTrace({
  content,
  onSelect,
  presentation,
  selectedLineId,
  view = "full",
}: Props) {
  const { activityDescriptions, cashBalanceScope } = content;
  const { exchangeRates } = presentation;
  const showTotals = view !== "lines";
  const showLines = view !== "totals";
  const headingId = view === "totals" ? "cash-activity-totals-heading" : "cash-activity-heading";
  const selectableLines = presentation.activities.flatMap((activity) =>
    activity.lines.map((line) => ({ ...line, activityId: activity.id })),
  );
  const representativeLines = (cashFlowProfile(content.ticker)?.representativeLines ?? []).map((lineId) => {
    const line = selectableLines.find((candidate) => candidate.id === lineId);
    if (!line) throw new Error(`Missing Cash Activity line: ${lineId}`);
    return line;
  });
  const selectedLine = selectableLines.find((line) => line.id === selectedLineId);
  const selectedActivityId = selectedLine?.activityId ?? null;
  const activityEquivalent = presentation.activities
    .map(
      (activity) =>
        `${activityLabels[activity.id]} ${formatSignedBillions(activity.amount)}, ${directionLabel(activity.direction)}`,
    )
    .join("; ");

  return (
    <section className={styles.trace} aria-labelledby={headingId}>
      <header className={styles.traceHeader}>
        <p className="eyebrow">Three activities · one scale</p>
        <h3 id={headingId}>Classify the activity before judging the sign.</h3>
        <p>
          All three totals use the same scale. A longer bar is a bigger amount; left
          means cash went out, right means cash came in.
        </p>
      </header>

      {showTotals ? (
      <>
      <div
        aria-label={`${activityEquivalent}.${exchangeRates ? ` Effect of exchange rates ${formatSignedBillions(exchangeRates.amount)}.` : ""} Reported net change in cash ${formatSignedBillions(presentation.change.amount)}. Beginning balance of ${cashBalanceScope.toLowerCase()} ${formatBillions(presentation.balance.beginning)}, plus change ${formatSignedBillions(presentation.balance.change)}, equals ending balance of ${cashBalanceScope.toLowerCase()} ${formatBillions(presentation.balance.ending)}.`}
        className={styles.activityFigure}
        role="img"
      >
        <div className={styles.scaleLegend} aria-hidden="true">
          <span>Cash outflow ←</span>
          <span>0</span>
          <span>→ Cash inflow</span>
        </div>
        <div className={styles.activityRows}>
          {presentation.activities.map((activity) => (
            <div
              className={styles.activityRow}
              data-highlighted={selectedActivityId === activity.id || undefined}
              data-activity={activity.id}
              key={activity.id}
            >
              <div className={styles.activityIdentity}>
                <strong>{activityLabels[activity.id]}</strong>
                <span>{activityDescriptions[activity.id]}</span>
              </div>
              <div className={styles.quantitativeArea} aria-hidden="true">
                <span className={styles.zeroAxis} />
                <span
                  className={styles.activityBar}
                  data-direction={activity.direction}
                  style={quantitativeStyle(activity.magnitudePercent)}
                />
              </div>
              <div className={styles.activityAmount}>
                <strong>{formatSignedBillions(activity.amount)}</strong>
                <span>{directionLabel(activity.direction)}</span>
              </div>
            </div>
          ))}
          {exchangeRates ? (
            <div className={styles.activityRow} data-activity="exchange-rates">
              <div className={styles.activityIdentity}>
                <strong>Exchange rates</strong>
                <span>Not an activity: the same cash, worth a different amount in dollars.</span>
              </div>
              <div className={styles.quantitativeArea} aria-hidden="true">
                <span className={styles.zeroAxis} />
                <span
                  className={styles.activityBar}
                  data-direction={exchangeRates.direction}
                  style={quantitativeStyle(exchangeRates.magnitudePercent)}
                />
              </div>
              <div className={styles.activityAmount}>
                <strong>{formatSignedBillions(exchangeRates.amount)}</strong>
                <span>change in value</span>
              </div>
            </div>
          ) : null}
          <div className={`${styles.activityRow} ${styles.changeRow}`}>
            <div className={styles.activityIdentity}>
              <strong>Reported change</strong>
              <span>{exchangeRates ? "Three activity totals and exchange rates together" : "All three activity totals together"}</span>
            </div>
            <div className={styles.quantitativeArea} aria-hidden="true">
              <span className={styles.zeroAxis} />
              <span
                className={styles.activityBar}
                data-direction={presentation.change.direction}
                style={quantitativeStyle(presentation.change.magnitudePercent)}
              />
            </div>
            <div className={styles.activityAmount}>
              <strong>{formatSignedBillions(presentation.change.amount)}</strong>
              <span>{directionLabel(presentation.change.direction)}</span>
            </div>
          </div>
        </div>
      </div>

      <div className={styles.balanceBridge} aria-label="Cash balance reconciliation">
        <div>
          <span>Beginning balance</span>
          <small>{cashBalanceScope}</small>
          <strong>{formatBillions(presentation.balance.beginning)}</strong>
        </div>
        <span aria-hidden="true">+</span>
        <div><span>Reported change</span><strong>{formatSignedBillions(presentation.balance.change)}</strong></div>
        <span aria-hidden="true">=</span>
        <div>
          <span>Ending balance</span>
          <small>{cashBalanceScope}</small>
          <strong>{formatBillions(presentation.balance.ending)}</strong>
        </div>
      </div>
      </>
      ) : null}

      {showLines ? (
      <div className={styles.lineStudy}>
        <section aria-labelledby="cash-examples-heading" className={styles.examples}>
          <p className="eyebrow" id="cash-examples-heading">Inspect a reported line</p>
          <div className={styles.exampleList}>
            {representativeLines.map((line) => (
              <button
                aria-pressed={selectedLineId === line.id}
                data-direction={line.direction}
                key={line.id}
                onClick={() => onSelect(line.id)}
                type="button"
              >
                <span>{activityLabels[line.activityId]}</span>
                <strong>{lineCopyFor(content, line.id).reportedLabel}</strong>
                <small>{formatSignedBillions(line.amount)}</small>
              </button>
            ))}
          </div>
        </section>

        <aside className={styles.inspector} aria-live="polite">
          {selectedLine ? (
            <>
              <p className="eyebrow">{activityLabels[selectedLine.activityId]} activity</p>
              <h4>{lineCopyFor(content, selectedLine.id).reportedLabel}</h4>
              <strong>{formatSignedBillions(selectedLine.amount)}</strong>
              <p>{lineCopyFor(content, selectedLine.id).helper}</p>
              <dl>
                <div><dt>Classification</dt><dd>{activityLabels[selectedLine.activityId]}</dd></div>
                <div><dt>Direction</dt><dd>{directionLabel(selectedLine.direction)}</dd></div>
              </dl>
              <p className={styles.qualityBoundary}>{content.signBoundary}</p>
            </>
          ) : (
            <>
              <p className="eyebrow">Classification → direction → magnitude</p>
              <h4>Choose a line to see where it sits.</h4>
              <p>
                {view === "full"
                  ? "The three totals and balance reconciliation are already complete. "
                  : null}
                Inspecting a line adds context; it does not unlock the lesson.
              </p>
            </>
          )}
        </aside>
      </div>
      ) : null}
    </section>
  );
}

export function CashActivityLineBar({ line }: { line: CashActivityPresentationLine }) {
  return (
    <span className={styles.childScale} aria-hidden="true">
      <span className={styles.zeroAxis} />
      <span
        className={styles.activityBar}
        data-direction={line.direction}
        style={quantitativeStyle(line.magnitudePercent)}
      />
    </span>
  );
}
