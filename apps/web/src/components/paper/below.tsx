/* What a lesson keeps under its desk: the notes, the filing behind every
   number, the practice, the detail and all steps as text. */
import type { ReactNode } from "react";

import { formatBillions, formatDate, roundedGapNote, roundedSumNote } from "@/components/v3/format";
import { deskRows, saidBy } from "@/lib/lesson-scenes/desk-words";
import { applyLive, liveFacts, liveValue, newLearner } from "@/lib/lesson-scenes/live";
import type { LessonPlan, LiveValue, Rich } from "@/lib/lesson-scenes/types";
import { evidenceMark, type Evidence } from "@/lib/paper-scene";

import styles from "./below.module.css";
import { Fold } from "./fold";
import practice from "./practice.module.css";

export function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.block}>
      <h2>{title}</h2>
      <div className={styles.content}>{children}</div>
    </section>
  );
}

export function KeepInMind({ notes, lookAt }: { notes: string[]; lookAt?: string[] }) {
  return (
    <Block title="Keep in mind">
      <ul className={styles.notes}>{notes.map((note) => <li key={note}>{note}</li>)}</ul>
      {lookAt ? (
        <>
          <h3>When you judge this yourself, look at</h3>
          <ul className={styles.notes}>{lookAt.map((item) => <li key={item}>{item}</li>)}</ul>
        </>
      ) : null}
    </Block>
  );
}

/** The four papers, and where this lesson's data comes from. */
export function PaperKey({ note }: { note?: ReactNode }) {
  return (
    <div className={styles.fine}>
      <p>
        ■ White paper: the company reported it. ▲ Light blue: FinPath calculated it. ● Orange: you chose it. ○ A dashed outline: not available yet.
      </p>
      {note ? <p>{note}</p> : null}
    </div>
  );
}

/* ---------------- tables ---------------- */

export function Mark({ ev }: { ev: Evidence }) {
  return (
    <>
      <i className={styles.mark} aria-hidden="true">{evidenceMark[ev]}</i>
      <span className="sr-only">{saidBy[ev]}: </span>
    </>
  );
}

export type Row = { label: ReactNode; value: ReactNode; ev?: Evidence; note?: ReactNode; /** The value is words, not an amount. */ words?: boolean };

/** The working behind one figure, line by line, with exact amounts. */
export function Receipt({ title, rows, children }: { title: string; rows: Row[]; children?: ReactNode }) {
  return (
    <div className={styles.receipt}>
      <table>
        <caption>{title}</caption>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>
              <th scope="row">
                {row.ev ? <Mark ev={row.ev} /> : null}
                {row.label}
                {row.note ? <small>{row.note}</small> : null}
              </th>
              <td data-words={row.words || row.ev === "none" ? "" : undefined}>{row.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {children}
    </div>
  );
}

/** A few columns side by side. Each cell is already formatted. */
export function Table({ title, head, rows, children }: { title: string; head: string[]; rows: ReactNode[][]; children?: ReactNode }) {
  return (
    <div className={styles.receipt}>
      <div className={styles.scroll}>
        <table data-columns="">
          <caption>{title}</caption>
          <thead><tr>{head.map((cell) => <th key={cell} scope="col">{cell}</th>)}</tr></thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index}>
                {row.map((cell, column) => (column === 0 ? <th key={column} scope="row">{cell}</th> : <td key={column}>{cell}</td>))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {children}
    </div>
  );
}

export function Fine({ children }: { children: ReactNode }) {
  return <p className={styles.fineLine}>{children}</p>;
}

/** A short list a reader can open inside a block. */
export function Minor({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <details className={styles.minor}>
      <summary>{summary}</summary>
      <ul className={styles.notes}>{children}</ul>
    </details>
  );
}

/** Says why shown figures may not match a hand calculation (tests/browser/rounding.spec.mjs). */
export function RoundingNote({ children }: { children: ReactNode }) {
  return <p className={styles.fineLine} data-rounding-note="">{children}</p>;
}

export function SourceLink({ href, children }: { href?: string | null; children: ReactNode }) {
  return href ? <a href={href} target="_blank" rel="noreferrer">{children} ↗</a> : <span>{children}</span>;
}

export type FilingFacts = { form: string; filedAt: string; accession: string; sourceUrl: string };

/** Company, period and the filing itself. */
export function FilingLine({ company, when, filing, before }: { company: string; when: ReactNode; filing: FilingFacts; before?: string }) {
  return (
    <Fine>
      {company} · {when} · {before ?? ""}Form {filing.form} filed {formatDate(filing.filedAt)} · accession {filing.accession} ·{" "}
      <SourceLink href={filing.sourceUrl}>SEC filing</SourceLink>
    </Fine>
  );
}

/* ---------------- closed parts ---------------- */

/** The working exercise kept from the earlier lessons, closed until wanted. */
export function Practice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className={styles.fold} data-practice="">
      <summary>Practice more<small>{title}</small></summary>
      <div className={`${styles.foldBody} ${practice.bridge} ${practice.practice}`}>{children}</div>
    </details>
  );
}

export function MoreDetail({ children }: { children: ReactNode }) {
  return (
    <details className={styles.fold} data-detail="">
      <summary>More detail</summary>
      <div className={`${styles.foldBody} ${practice.bridge} ${practice.detail}`}>{children}</div>
    </details>
  );
}

function PlainRich({ rich, fill }: { rich: Rich; fill: (value: LiveValue) => string }) {
  return rich.map((piece, index) => {
    if (typeof piece === "string") return piece;
    if ("term" in piece) return <dfn key={index}>{piece.term}</dfn>;
    return <b key={index}>{"live" in piece ? fill(piece.live) : piece.figure}</b>;
  });
}

/** Every sentence and every figure of the lesson, for reading instead of watching. */
export function StepsAsText({ plan, children }: { plan: LessonPlan; children?: ReactNode }) {
  const facts = liveFacts(plan.steps);
  const fill = (value: LiveValue) => (value === "guess" ? "your guess" : liveValue(value, newLearner, facts));
  return (
    <Fold title="All steps as text">
      <ol className={styles.steps}>
        {plan.steps.map((step) => {
          const rows = deskRows(step.live && step.live.kind !== "flag" ? applyLive(step.scene, step.live, newLearner) : step.scene);
          const rounded = step.rounded ?? step.toggle?.rounded?.on ?? step.toggle?.rounded?.off;
          return (
            <li key={step.id}>
              {step.check ? <p><strong>Check yourself</strong></p> : null}
              {step.line ? <p><strong>You can now say</strong></p> : null}
              {step.say.map((rich, index) => <p key={index}><PlainRich rich={rich} fill={fill} /></p>)}
              {step.line ? <p><PlainRich rich={step.line} fill={fill} /></p> : null}
              {step.note ? <p>{step.note}</p> : null}
              {rounded ? <RoundingNote>{rounded === "sum" ? roundedSumNote : roundedGapNote}</RoundingNote> : null}
              {step.guess ? <p>Guess first: {step.guess.names ? step.guess.choices.join(", ") : step.guess.choices.join(", ").toLowerCase()}?</p> : null}
              {step.toggle ? <p><PlainRich rich={step.toggle.on} fill={fill} /> Without them: <PlainRich rich={step.toggle.off} fill={fill} /></p> : null}
              {step.check ? (
                <>
                  <p><PlainRich rich={step.check.question} fill={fill} /></p>
                  <ul>{step.check.choices.map((choice) => <li key={choice}>{choice}</li>)}</ul>
                  <p>Answer: {step.check.choices[step.check.answer]}. {step.check.yes}</p>
                </>
              ) : null}
              {rows.length ? <p className={styles.desk}>On the desk: {rows.join("; ")}.</p> : null}
            </li>
          );
        })}
      </ol>
      {children}
    </Fold>
  );
}

/* ---------------- status lines ---------------- */

export function Unavailable({ children }: { children: ReactNode }) {
  return <p role="status" data-unavailable="">{children}</p>;
}

/**
 * The company has filed a newer annual report than the one FinPath checked.
 * Its numbers are not used until it is checked; say so plainly.
 */
export function NewerFilingNote({
  companyName,
  newerFiling,
  fiscalYear,
}: {
  companyName: string;
  newerFiling: { filedAt: string; accession: string } | null | undefined;
  fiscalYear: number;
}) {
  if (!newerFiling) return null;
  return (
    <p className={styles.newer}>
      {companyName.replace(/,?\s+(Inc\.|Corporation)$/u, "")} filed a newer annual report on {formatDate(newerFiling.filedAt)}. FinPath hasn’t checked it yet, so these
      numbers stay at FY{fiscalYear}.
    </p>
  );
}

export const billionsWithSign = (amount: number) => `${amount >= 0 ? "+" : ""}${formatBillions(amount)}`;
