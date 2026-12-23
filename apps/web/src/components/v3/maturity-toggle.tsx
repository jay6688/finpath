"use client";

// Lesson 10 practice: switch the longer-dated securities in or out and watch
// the cash-and-securities comparison with borrowings change. Every amount is a
// reported line or a FinPath sum of reported lines; nothing is estimated.
import { useState } from "react";

import { useLearningProgress } from "@/components/learning-progress-provider";

import { formatBillions, unroundedGapNote } from "./format";
import { InlineNum, Num } from "./ui";
import styles from "./v3.module.css";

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
  if (gap === 0) return <>exactly equal to borrowings</>;
  if (Math.abs(gap) < 50_000_000) return <>within $0.1B of borrowings</>;
  return (
    <>
      <InlineNum kind="calculated">{formatBillions(Math.abs(gap))}</InlineNum> {gap > 0 ? "more than" : "less than"} borrowings
    </>
  );
}

export function MaturityToggle({
  companyName,
  cash,
  currentSecurities,
  nonCurrentSecurities,
  borrowings,
  basis,
}: MaturityToggleProps) {
  const { markExplored } = useLearningProgress();
  const [include, setInclude] = useState(true);
  const [touched, setTouched] = useState(false);

  const longLabel = basis ? "securities that mature in more than a year" : "securities classified as non-current";
  const counted = nonCurrentSecurities !== null && include ? nonCurrentSecurities : 0;
  const held = cash + currentSecurities + counted;
  const withLong = cash + currentSecurities + (nonCurrentSecurities ?? 0);
  const withoutLong = cash + currentSecurities;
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
    <div className={styles.toggleLab}>
      <button
        aria-checked={include}
        className={styles.switch}
        onClick={toggle}
        role="switch"
        type="button"
      >
        <span className={styles.switchTrack} aria-hidden="true">
          <span className={styles.switchThumb} />
        </span>
        <span>Count {longLabel}</span>
      </button>

      <div className={styles.toggleBars}>
        <div className={styles.toggleRow}>
          <Num kind="calculated" size="md" source={include ? "Cash + all securities" : "Cash + short-term securities"} value={formatBillions(held)} />
          <div className={styles.barTrack} aria-hidden="true">
            <div className={styles.barFill} style={{ width: width(held) }} />
          </div>
        </div>
        <div className={styles.toggleRow}>
          <Num kind="calculated" size="md" source="Borrowings" value={formatBillions(borrowings)} />
          <div className={styles.barTrack} aria-hidden="true">
            <div className={styles.barFill} style={{ width: width(borrowings) }} />
          </div>
        </div>
      </div>

      <p className={styles.toggleResult} aria-live="polite">
        {nonCurrentSecurities === null ? (
          <>
            {companyName}’s reviewed balance sheet has no {longLabel}, so the switch changes nothing here: cash and
            securities are {gapSentence(withoutLong, borrowings)}.
          </>
        ) : (
          <>
            {include ? "Counting" : "Leaving out"} the <InlineNum kind="reported">{formatBillions(nonCurrentSecurities)}</InlineNum> in {longLabel}, cash and
            securities are {gapSentence(held, borrowings)}.
            {touched
              ? flips
                ? " Switching flips which side is bigger — the definition of “cash” changes the answer."
                : " Switching changes the gap, but not which side is bigger."
              : null}
          </>
        )}
      </p>
      <p className={styles.fine}>{!touched ? "Try the switch. " : null}<span data-rounding-note="">{unroundedGapNote}</span></p>
    </div>
  );
}
