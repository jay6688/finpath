"use client";

// Lesson 10 practice: switch the longer-dated securities in or out and watch
// the cash-and-securities comparison with borrowings change. Every amount is a
// reported line or a FinPath sum of reported lines; nothing is estimated.
import { useState } from "react";

import { useLearningProgress } from "@/components/learning-progress-provider";
import styles from "@/components/paper/practice.module.css";
import { formatBillions, unroundedGapNote } from "@/components/v3/format";

export type MaturityToggleProps = {
  companyName: string;
  cash: number;
  currentSecurities: number;
  /** null when the reviewed balance sheet has no non-current securities line. */
  nonCurrentSecurities: number | null;
  borrowings: number;
  /** The filing's own reason for the non-current classification, if reviewed. */
  basis: string | null;
};

function gapSentence(held: number, borrowings: number) {
  const gap = held - borrowings;
  if (gap === 0) return "exactly equal to borrowings";
  if (Math.abs(gap) < 50_000_000) return "within $0.1B of borrowings";
  return <><b>{formatBillions(Math.abs(gap))}</b> {gap > 0 ? "more than" : "less than"} borrowings</>;
}

export function MaturityToggle({ companyName, cash, currentSecurities, nonCurrentSecurities, borrowings, basis }: MaturityToggleProps) {
  const { markExplored } = useLearningProgress();
  const [include, setInclude] = useState(true);
  const [touched, setTouched] = useState(false);

  const longLabel = basis ? "securities that mature in more than a year" : "securities classified as non-current";
  const withoutLong = cash + currentSecurities;
  const withLong = withoutLong + (nonCurrentSecurities ?? 0);
  const held = include ? withLong : withoutLong;
  const flips = Math.sign(withLong - borrowings) !== Math.sign(withoutLong - borrowings);
  const max = Math.max(withLong, borrowings);
  const width = (amount: number) => `${max > 0 ? (amount / max) * 100 : 0}%`;

  function toggle() {
    setInclude((value) => !value);
    if (!touched) {
      setTouched(true);
      markExplored(["cash-and-debt"]);
    }
  }

  return (
    <div className={styles.form}>
      <button aria-checked={include} className={styles.switch} onClick={toggle} role="switch" type="button">
        <i aria-hidden="true" />
        <span>Count {longLabel}</span>
      </button>
      <dl className={styles.bars}>
        <div>
          <dt><span>▲ {include ? "Cash + all securities" : "Cash + short-term securities"}</span><b>{formatBillions(held)}</b></dt>
          <dd aria-hidden="true"><i style={{ width: width(held) }} /></dd>
        </div>
        <div>
          <dt><span>▲ Borrowings</span><b>{formatBillions(borrowings)}</b></dt>
          <dd aria-hidden="true"><i style={{ width: width(borrowings) }} /></dd>
        </div>
      </dl>
      <p aria-live="polite">
        {nonCurrentSecurities === null ? (
          <>
            {companyName}’s reviewed balance sheet has no {longLabel}, so the switch changes nothing here: cash and securities are {gapSentence(withoutLong, borrowings)}.
          </>
        ) : (
          <>
            {include ? "Counting" : "Leaving out"} the <b>{formatBillions(nonCurrentSecurities)}</b> in {longLabel}, cash and securities are {gapSentence(held, borrowings)}.
            {touched ? (flips ? " Switching flips which side is bigger. The definition of “cash” changes the answer." : " Switching changes the gap, but not which side is bigger.") : null}
          </>
        )}
      </p>
      <p className={styles.quiet}>{!touched ? "Try the switch. " : null}<span data-rounding-note="">{unroundedGapNote}</span></p>
    </div>
  );
}
