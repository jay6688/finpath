"use client";

/* Lesson 7 hero (V3.1 §5.4): a cash waterfall from the three reviewed activity
   totals. It starts at 0, adds operating, then investing, then financing, and
   ends at the net (FinPath calculated ▲). When the filing has its own
   exchange-rate line, that is a fourth reported bar before the net, drawn to the
   same scale as the others. A positive total is an inflow, so its bar goes up. Values come from the reviewed cash
   flow statement; nothing is a fallback. */

import type { ReactNode } from "react";

import { formatSignedBillions } from "./format";
import { Reveal, StepStory, useStage, type Stage } from "./motion";
import styles from "./hero-waterfall.module.css";

/* All visible copy, in one place for a later translation. */
const copy = {
  label: (company: string, year: number, exchangeRates: boolean) =>
    `${company}’s FY${year} cash: three activities${exchangeRates ? ", exchange rates" : ""} and their net`,
  bars: { operating: "Operating", investing: "Investing", financing: "Financing", exchangeRates: "Exchange rates" },
  net: (exchangeRates: boolean) => (exchangeRates ? "Net of all four" : "Net of the three"),
  zero: "$0",
  legendReported: (company: string) => `${company} reported`,
  legendCalculated: "FinPath calculated",
};

type Movements = {
  operating: number;
  investing: number;
  financing: number;
  /** null: the filing has no exchange-rate line, so there is no bar for it. */
  exchangeRates: number | null;
};

const W = 1000;
const H = 520;
const TOP = 40;
const BOTTOM = 470;
/** Height of a label plus its gap on the narrowest phone (320px), in viewBox units. */
const LABEL_ROOM = 75;
/** Bar width, the distance between bars and the left margin, by number of bars. */
const layouts = { 4: { bar: 150, slot: 250, margin: 40 }, 5: { bar: 140, slot: 200, margin: 30 } } as const;

function FallFigure({ values, stage, companyName }: { values: Movements; stage: Stage; companyName: string }) {
  const reported = [
    { key: "operating", amount: values.operating },
    { key: "investing", amount: values.investing },
    { key: "financing", amount: values.financing },
    ...(values.exchangeRates === null ? [] : [{ key: "exchangeRates", amount: values.exchangeRates }]),
  ] as Array<{ key: keyof typeof copy.bars; amount: number }>;
  const levels = reported.reduce((all, { amount }) => [...all, all[all.length - 1] + amount], [0]);
  const net = levels[levels.length - 1];
  const lo = Math.min(...levels);
  const hi = Math.max(...levels);
  const y = (amount: number) => TOP + ((hi - amount) / (hi - lo || 1)) * (BOTTOM - TOP);

  const bars = [
    ...reported.map(({ key, amount }, index) => ({
      key: key as string,
      label: copy.bars[key],
      amount,
      from: levels[index],
      to: levels[index + 1],
      step: index + 1,
      kind: "reported" as const,
    })),
    {
      key: "net",
      label: copy.net(values.exchangeRates !== null),
      amount: net,
      from: 0,
      to: net,
      step: reported.length,
      kind: "calculated" as const,
    },
  ];
  const { bar: BAR, slot: SLOT, margin: MARGIN } = layouts[bars.length === 5 ? 5 : 4];

  /** Where a label sits. Usually on top of its bar, with two exceptions. */
  const labelSpot = (index: number): { at: number; side: "above" | "below" } => {
    const { from, to } = bars[index];
    const [top, bottom] = [Math.min(y(from), y(to)), Math.max(y(from), y(to))];
    // Just under the zero line, the line would run through the label: sit above the line.
    if (top > y(0) && top - LABEL_ROOM < y(0)) return { at: y(0), side: "above" };
    // Five bars are close together, so a fall right after a rise goes underneath:
    // both start at the same height and the two labels would touch on a small phone.
    const afterRise = index > 0 && bars[index - 1].to > bars[index - 1].from && to < from;
    if (bars.length === 5 && afterRise && bottom + LABEL_ROOM < y(0)) return { at: bottom, side: "below" };
    return { at: top, side: "above" };
  };

  return (
    <div className={styles.figure}>
      <svg viewBox={`0 0 ${W} ${H}`} className={styles.svg} aria-hidden="true" focusable="false">
        <line x1={0} x2={W} y1={y(0)} y2={y(0)} className={styles.zero} />
        {bars.map((bar, index) => {
          const x = MARGIN + index * SLOT;
          const top = Math.min(y(bar.from), y(bar.to));
          const height = Math.max(Math.abs(y(bar.from) - y(bar.to)), 1.5);
          const up = bar.to >= bar.from;
          return (
            <Reveal
              key={bar.key}
              stage={stage}
              at={bar.step}
              as="g"
              variant={up ? "grow-y" : "grow-down"}
              className={bar.key === "net" ? styles.later : undefined}
            >
              <rect
                x={x}
                y={top}
                width={BAR}
                height={height}
                className={bar.kind === "calculated" ? styles.calculated : up ? styles.inflow : styles.outflow}
              />
            </Reveal>
          );
        })}
        {bars.slice(0, -1).map((bar, index) => (
          <Reveal key={`link-${bar.key}`} stage={stage} at={bar.step} as="g" variant="fade">
            <line x1={MARGIN + index * SLOT + BAR} x2={MARGIN + (index + 1) * SLOT} y1={y(bar.to)} y2={y(bar.to)} className={styles.connector} />
          </Reveal>
        ))}
      </svg>
      {bars.map((bar, index) => {
        const spot = labelSpot(index);
        return (
          <Reveal key={`label-${bar.key}`} stage={stage} at={bar.step} variant="fade" className={`${styles.label} ${bar.key === "net" ? styles.later : ""}`}>
            <span
              className={styles.labelInner}
              data-kind={bar.kind}
              data-side={spot.side}
              style={{ left: `${((MARGIN + index * SLOT) / W) * 100}%`, width: `${(BAR / W) * 100}%`, top: `${(spot.at / H) * 100}%` }}
            >
              <b>
                <span aria-hidden="true">{bar.kind === "calculated" ? "▲" : "■"}</span> {formatSignedBillions(bar.amount)}
              </b>
            </span>
          </Reveal>
        );
      })}
      <div className={styles.axis} aria-hidden="true">
        {bars.map((bar, index) => (
          <span key={bar.key} style={{ left: `${((MARGIN + index * SLOT) / W) * 100}%`, width: `${(BAR / W) * 100}%` }}>
            {bar.label}
          </span>
        ))}
      </div>
      <p className={styles.legend}>
        <span><b className={styles.keyReported} aria-hidden="true">■</b> {copy.legendReported(companyName)}</span>
        <span><b className={styles.keyCalculated} aria-hidden="true">▲</b> {copy.legendCalculated}</span>
      </p>
    </div>
  );
}

export function CashWaterfall({
  values,
  companyName,
  fiscalYear,
  steps,
}: {
  values: Movements;
  companyName: string;
  fiscalYear: number;
  /** One step text per reported bar; they carry every number in words. */
  steps: ReactNode[];
}) {
  const stage = useStage(steps.length, { autoplay: false });
  return (
    <StepStory
      stage={stage}
      label={copy.label(companyName, fiscalYear, values.exchangeRates !== null)}
      figure={<FallFigure values={values} stage={stage} companyName={companyName} />}
      steps={steps}
    />
  );
}
