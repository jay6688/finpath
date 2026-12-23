"use client";

/* Lesson 7 hero (V3.1 §5.4): a cash waterfall from the three reviewed activity
   totals. It starts at 0, adds operating, then investing, then financing, and
   ends at the net of the three (FinPath calculated ▲). A positive investing
   total is an inflow, so its bar goes up. Values come from the reviewed cash
   flow statement; nothing is a fallback. */

import type { ReactNode } from "react";

import { formatSignedBillions } from "./format";
import { Reveal, StepStory, useStage, type Stage } from "./motion";
import styles from "./hero-waterfall.module.css";

/* All visible copy, in one place for a later translation. */
const copy = {
  label: (company: string, year: number) => `${company}’s FY${year} cash: three activities and their net`,
  bars: { operating: "Operating", investing: "Investing", financing: "Financing", net: "Net of the three" },
  zero: "$0",
  legendReported: (company: string) => `${company} reported`,
  legendCalculated: "FinPath calculated",
};

type Activities = { operating: number; investing: number; financing: number };

const W = 1000;
const H = 520;
const TOP = 40;
const BOTTOM = 470;
const BAR = 150;
const SLOT = 250;

function FallFigure({ values, stage, companyName }: { values: Activities; stage: Stage; companyName: string }) {
  const net = values.operating + values.investing + values.financing;
  const levels = [0, values.operating, values.operating + values.investing, net];
  const lo = Math.min(0, ...levels);
  const hi = Math.max(0, ...levels);
  const y = (amount: number) => TOP + ((hi - amount) / (hi - lo || 1)) * (BOTTOM - TOP);

  const bars = [
    { key: "operating" as const, from: 0, to: levels[1], step: 1, kind: "reported" as const },
    { key: "investing" as const, from: levels[1], to: levels[2], step: 2, kind: "reported" as const },
    { key: "financing" as const, from: levels[2], to: levels[3], step: 3, kind: "reported" as const },
    { key: "net" as const, from: 0, to: net, step: 3, kind: "calculated" as const },
  ];
  const amounts = { operating: values.operating, investing: values.investing, financing: values.financing, net };

  return (
    <div className={styles.figure}>
      <svg viewBox={`0 0 ${W} ${H}`} className={styles.svg} aria-hidden="true" focusable="false">
        <line x1={0} x2={W} y1={y(0)} y2={y(0)} className={styles.zero} />
        {bars.map((bar, index) => {
          const x = 40 + index * SLOT;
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
        {bars.slice(0, 3).map((bar, index) => (
          <Reveal key={`link-${bar.key}`} stage={stage} at={bar.step} as="g" variant="fade">
            <line x1={40 + index * SLOT + BAR} x2={40 + (index + 1) * SLOT} y1={y(bar.to)} y2={y(bar.to)} className={styles.connector} />
          </Reveal>
        ))}
      </svg>
      {bars.map((bar, index) => {
        const top = Math.min(y(bar.from), y(bar.to));
        return (
          <Reveal key={`label-${bar.key}`} stage={stage} at={bar.step} variant="fade" className={`${styles.label} ${bar.key === "net" ? styles.later : ""}`}>
            <span
              className={styles.labelInner}
              data-kind={bar.kind}
              style={{ left: `${((40 + index * SLOT) / W) * 100}%`, width: `${(BAR / W) * 100}%`, top: `${(top / H) * 100}%` }}
            >
              <b>
                <span aria-hidden="true">{bar.kind === "calculated" ? "▲" : "■"}</span> {formatSignedBillions(amounts[bar.key])}
              </b>
            </span>
          </Reveal>
        );
      })}
      <div className={styles.axis} aria-hidden="true">
        {bars.map((bar, index) => (
          <span key={bar.key} style={{ left: `${((40 + index * SLOT) / W) * 100}%`, width: `${(BAR / W) * 100}%` }}>
            {copy.bars[bar.key]}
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
  values: Activities;
  companyName: string;
  fiscalYear: number;
  /** Three step texts, which carry every number in words. */
  steps: [ReactNode, ReactNode, ReactNode];
}) {
  const stage = useStage(3, { autoplay: false });
  return (
    <StepStory
      stage={stage}
      label={copy.label(companyName, fiscalYear)}
      figure={<FallFigure values={values} stage={stage} companyName={companyName} />}
      steps={steps}
    />
  );
}
