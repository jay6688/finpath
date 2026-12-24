"use client";

/* Lesson 5 hero (V3.1 §5.3): guess first, then 100 squares light up to the
   FinPath-calculated amount kept per $100 of sales. The guess lives only in
   this component's state: it is never stored and never touches learning
   progress. There is no score and no right/wrong. The lesson still completes
   through its own check in Work it through. */

import { useId, useState } from "react";

import { formatPerHundred, formatWholeDollars } from "./format";
import { useAnswerGate } from "./answer-gate";
import { StageFrame, useStage } from "./motion";
import styles from "./hero-guess.module.css";

/* All visible copy, in one place for a later translation. */
const copy = {
  question: (company: string, year: number) =>
    `Out of every $100 in sales in FY${year}, how much do you think ${company} kept?`,
  sliderLabel: "Your guess, in dollars out of $100",
  check: "Reveal",
  showMe: "Show me",
  showMeHint: "Rather not guess? Show me skips straight to the answer.",
  guessed: (value: string) => `You guessed ${value}`,
  kept: (company: string, value: string) => `${company} kept ${value}`,
  gridLabel: (company: string, value: string, year: number) =>
    `100 squares, one per dollar of sales. ${value} of them are lit: what ${company} kept of every $100 in FY${year}.`,
  scale: "Each square is $1 of every $100 in sales",
  again: "Change my guess",
};

export function GuessReveal({
  companyName,
  shortName,
  fiscalYear,
  perHundred,
}: {
  companyName: string;
  shortName: string;
  fiscalYear: number;
  /** FinPath's derived amount per $100, already rounded to one decimal (displayPercent). */
  perHundred: number;
}) {
  const [guess, setGuess] = useState(50);
  const [touched, setTouched] = useState(false);
  const [revealed, setRevealed] = useState<"guess" | "skip" | null>(null);
  const stage = useStage(1, { autoplay: true });
  const gate = useAnswerGate();
  const sliderId = useId();
  const answer = formatPerHundred(perHundred);
  const full = Math.floor(perHundred);
  const part = Math.round((perHundred - full) * 10) / 10;

  const reveal = (how: "guess" | "skip") => {
    setRevealed(how);
    gate?.reveal();
    stage.replay();
  };

  if (!revealed) {
    return (
      <div className={styles.ask}>
        <label htmlFor={sliderId} className={styles.question}>
          {copy.question(shortName, fiscalYear)}
        </label>
        <div className={styles.sliderRow}>
          <input
            id={sliderId}
            type="range"
            min={0}
            max={100}
            step={1}
            value={guess}
            aria-label={copy.sliderLabel}
            aria-valuetext={formatWholeDollars(guess)}
            onChange={(event) => {
              setGuess(Number(event.target.value));
              setTouched(true);
            }}
            className={styles.slider}
          />
          <output htmlFor={sliderId} className={styles.guessValue} data-touched={touched || undefined}>
            <span aria-hidden="true">●</span> {formatWholeDollars(guess)}
          </output>
        </div>
        <div className={styles.actions}>
          <button type="button" className={styles.primary} onClick={() => reveal("guess")} disabled={!touched}>
            {copy.check}
          </button>
          <button type="button" className={styles.secondary} onClick={() => reveal("skip")}>
            {copy.showMe}
          </button>
        </div>
        <p className={styles.hint}>{copy.showMeHint}</p>
      </div>
    );
  }

  return (
    <div className={styles.result}>
      <p className={styles.compare} aria-live="polite">
        {revealed === "guess" ? (
          <>
            <span className={styles.yours}>
              <span aria-hidden="true">●</span> {copy.guessed(formatWholeDollars(guess))}
            </span>
          </>
        ) : null}
        {/* The "·" travels with the second half, so a line never ends with it. */}
        <span className={styles.tail}>
          {revealed === "guess" ? (
            <span className={styles.dot} aria-hidden="true">
              ·
            </span>
          ) : null}
          <span className={styles.calculated}>
            <span aria-hidden="true">▲</span> {copy.kept(shortName, answer)}
          </span>
        </span>
      </p>
      <StageFrame stage={stage} label={copy.gridLabel(companyName, answer, fiscalYear)} className={styles.frame}>
        <div className={styles.grid} aria-hidden="true">
          {Array.from({ length: 100 }, (_, index) => {
            const fill = index < full ? 1 : index === full ? part : 0;
            const lit = fill > 0 && stage.reached >= 1;
            const guessed = revealed === "guess" && index === Math.max(0, guess - 1) && guess > 0;
            return (
              <span key={index} className={styles.cell} data-guess={guessed || undefined}>
                {fill > 0 ? (
                  <span
                    className={styles.fill}
                    data-on={lit || undefined}
                    style={{
                      ["--fill" as string]: fill,
                      ["--i" as string]: index,
                    }}
                  />
                ) : null}
              </span>
            );
          })}
        </div>
      </StageFrame>
      <p className={styles.scale}>{copy.scale}</p>
      <div className={styles.actions}>
        <button type="button" className={styles.secondary} onClick={() => setRevealed(null)}>
          {copy.again}
        </button>
      </div>
    </div>
  );
}
