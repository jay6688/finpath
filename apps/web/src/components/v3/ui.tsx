// Redesign V3 lesson skeleton and shared presentation pieces.
// Evidence classes are encoded by shape + colour + words on every number:
// ■ reported, ▲ calculated by FinPath, ● chosen by you, ○ not available.
import Link from "next/link";
import type { ReactNode } from "react";

import {
  getLesson,
  lessonCatalog,
  lessonParts,
  lessonQuestionFor,
  lessonsInPart,
  type ConceptId,
  type LessonDefinition,
} from "@/lib/lesson-catalog";

import { PageTransition, SourcePopover, type Provenance } from "./motion";
import styles from "./v3.module.css";

export { styles as v3Styles };

export type NumKind = "reported" | "yours" | "calculated" | "unknown";

const numMeta: Record<NumKind, { shape: string; className: string }> = {
  reported: { shape: "■", className: styles.numReported },
  yours: { shape: "●", className: styles.numYours },
  calculated: { shape: "▲", className: styles.numCalculated },
  unknown: { shape: "○", className: styles.numUnknown },
};

export function Num({
  kind,
  source,
  value,
  size = "md",
  children,
  provenance,
}: {
  kind: NumKind;
  source: string;
  value: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  children?: ReactNode;
  /** Tap the number to see where it comes from (V3.1). */
  provenance?: Provenance;
}) {
  const meta = numMeta[kind];
  return (
    <span className={`${styles.num} ${meta.className} ${styles[`num_${size}`]}`}>
      <span className={styles.numSource}>
        <span aria-hidden="true">{meta.shape}</span> {source}
      </span>
      <span className={styles.numValue}>{provenance ? <SourcePopover provenance={provenance}>{value}</SourcePopover> : value}</span>
      {children ? <span className={styles.numNote}>{children}</span> : null}
    </span>
  );
}

/** Inline number inside a sentence, tagged with its evidence class. */
export function InlineNum({ kind, children }: { kind: Exclude<NumKind, "unknown">; children: ReactNode }) {
  const className = {
    reported: styles.inlineReported,
    calculated: styles.inlineCalculated,
    yours: styles.inlineYours,
  }[kind];
  const title = { reported: "Reported by the company", calculated: "Calculated by FinPath", yours: "You chose it" }[kind];
  return (
    <span className={`${styles.inlineNum} ${className}`} title={title}>
      {children}
    </span>
  );
}

/** Page wrapper for every V3 page. */
export function V3Page({ children }: { children: ReactNode }) {
  return (
    <PageTransition>
      <div className={styles.root}>{children}</div>
    </PageTransition>
  );
}

export function LessonTop({ lesson, companyShortName }: { lesson: LessonDefinition; companyShortName?: string }) {
  const part = lessonParts.find((item) => item.number === lesson.part);
  return (
    <div className={styles.lessonTop}>
      <nav className={styles.crumb} aria-label="Breadcrumb">
        <Link href="/learn">Learn</Link>
        <span aria-hidden="true"> · </span>
        {part ? `Part ${part.number}: ${part.question}` : "Finish"}
        <span> · Lesson {lesson.number} of {lessonCatalog.length}</span>
      </nav>
      <h1 className={styles.lessonTitle}>
        {companyShortName ? lessonQuestionFor(lesson, companyShortName) : lesson.question}
      </h1>
      <p className={styles.concept}>{lesson.title}</p>
    </div>
  );
}

export function Hero({ children }: { children: ReactNode }) {
  return <div className={styles.hero}>{children}</div>;
}

export function Section({
  label,
  title,
  children,
  tone = "bone",
}: {
  /** A small label above the title, only where the title does not already say it. */
  label?: string;
  title: string;
  children: ReactNode;
  tone?: "bone" | "navy" | "sky" | "white";
}) {
  return (
    <section className={`${styles.section} ${styles[`tone_${tone}`]}`} aria-label={title}>
      <div className={styles.sectionInner}>
        {label ? <p className={styles.sectionLabel}>{label}</p> : null}
        <h2 className={styles.sectionTitle}>{title}</h2>
        {children}
      </div>
    </section>
  );
}

/**
 * The interactive V2 teaching for a lesson. Open by default: this is where the
 * learner works the idea through. The token bridge re-skins V2 neutrals and
 * fonts to V3 without touching V2's labelled categorical colours.
 */
export function WorkItThrough({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={`${styles.section} ${styles.tone_white}`} aria-label="Work it through">
      <div className={styles.sectionInner}>
        <p className={styles.sectionLabel}>Work it through</p>
        <h2 className={styles.sectionTitle}>{title}</h2>
        <div className={`${styles.workBridge} ${styles.practice}`}>{children}</div>
      </div>
    </section>
  );
}

export function Receipt({ summary = "How we got this number", children }: { summary?: string; children: ReactNode }) {
  return (
    <details className={styles.receipt}>
      <summary>{summary}</summary>
      <div className={styles.receiptBody}>{children}</div>
    </details>
  );
}

export function ReceiptRow({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.receiptRow}>
      <span>{label}</span>
      {children}
    </div>
  );
}

/**
 * "What you can say now", styled as the lesson's contribution to its part's
 * single checkup line. Earlier lessons in a part show a draft of that line;
 * the part's last lesson completes it.
 */
/** The checkup (lesson 15) is written for this company only. */
export const checkupCompany = { ticker: "AAPL", slug: "aapl", shortName: "Apple" } as const;

export function SayLine({
  conceptId,
  sentence,
  lookAt,
  company,
  note,
}: {
  conceptId: ConceptId;
  sentence: ReactNode;
  lookAt: string[];
  /** The company the sentence is about, on lessons that can switch company. */
  company?: { ticker: string; name: string } | null;
  /** Why the sentence is about Apple while the page shows another company (lessons 6-8). */
  note?: string | null;
}) {
  const lesson = getLesson(conceptId);
  if (lesson.part === null) throw new Error(`${conceptId} has no checkup line`);
  const partLessons = lessonsInPart(lesson.part);
  const step = partLessons.findIndex((item) => item.id === conceptId) + 1;
  const complete = step === partLessons.length;
  const finisher = partLessons.at(-1);
  // Another company's sentence is practice, never a line of the Apple checkup.
  const other = company && company.ticker !== checkupCompany.ticker ? shortCompanyName(company.name) : null;
  return (
    <div className={styles.say}>
      <div className={styles.sayCard} data-stage={other ? "other" : complete ? "complete" : "draft"}>
        <span className={styles.sayTag}>
          {other
            ? `${other}’s version, not in your checkup`
            : `Checkup line ${lesson.part}, ${complete ? "complete" : `draft ${step} of ${partLessons.length}`}`}
        </span>
        <p className={styles.saySentence}>{sentence}</p>
        {note ? <p className={styles.sayNext}>{note}</p> : null}
        {other ? (
          <p className={styles.sayNext}>
            Your checkup uses {checkupCompany.shortName}.{" "}
            <Link href={`${lesson.href}?company=${checkupCompany.slug}`}>See {checkupCompany.shortName}’s line</Link>
          </p>
        ) : !complete && finisher ? (
          <p className={styles.sayNext}>Lesson {finisher.number} finishes this line.</p>
        ) : null}
      </div>
      <div className={styles.lookAt}>
        <p className={styles.lookAtTitle}>When you judge this yourself, look at</p>
        <ul>
          {lookAt.map((item) => <li key={item}>{item}</li>)}
        </ul>
      </div>
    </div>
  );
}

/** At most three notes; anything else goes into "More detail". */
export function Notes({ notes, more }: { notes: string[]; more?: ReactNode }) {
  return (
    <div className={styles.notes}>
      {/* Not a sequence, so not numbered (A9). */}
      <ul>
        {notes.slice(0, 3).map((note) => <li key={note}>{note}</li>)}
      </ul>
      {more ? (
        <details className={styles.more}>
          <summary>More detail</summary>
          <div className={`${styles.moreBody} ${styles.workBridge}`}>{more}</div>
        </details>
      ) : null}
    </div>
  );
}

export function SourceLink({ href, children }: { href?: string | null; children: ReactNode }) {
  return href ? (
    <a className={styles.source} href={href} target="_blank" rel="noreferrer">{children} ↗</a>
  ) : (
    <span className={styles.source}>{children}</span>
  );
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
  const [year, month, day] = newerFiling.filedAt.slice(0, 10).split("-").map(Number);
  const filed = new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  return (
    <p className={styles.newerFiling}>
      {shortCompanyName(companyName)} filed a newer annual report on {filed}. FinPath hasn’t checked it yet, so these
      numbers stay at FY{fiscalYear}.
    </p>
  );
}

export function Unavailable({ children }: { children: ReactNode }) {
  return <p className={styles.unavailable} role="status">{children}</p>;
}

export function CompanySwitcher({
  companies,
  selectedTicker,
  hrefFor,
}: {
  companies: Array<{ ticker: string; slug: string; name: string }>;
  selectedTicker: string;
  hrefFor: (slug: string) => string;
}) {
  return (
    <nav className={styles.switcher} aria-label="Choose a company">
      {companies.map((company) => (
        <Link
          key={company.ticker}
          href={hrefFor(company.slug)}
          aria-current={company.ticker === selectedTicker ? "page" : undefined}
          title={company.name}
        >
          {company.ticker}
        </Link>
      ))}
    </nav>
  );
}

/** The one place the number key appears on a page. */
export function NumberKey({ dataNote }: { dataNote?: ReactNode }) {
  return (
    <footer className={styles.footer}>
      <p className={styles.key}>
        <span><b className={styles.keyReported}>■</b> the company reported it</span>
        <span><b className={styles.keyYours}>●</b> you chose it</span>
        <span><b className={styles.keyCalculated}>▲</b> FinPath calculated it</span>
        <span><b className={styles.keyUnknown}>○</b> not available yet</span>
      </p>
      {dataNote ? <p className={styles.fine}>{dataNote}</p> : null}
      <p className={styles.fine}>FinPath explains numbers. It never tells you what to buy.</p>
    </footer>
  );
}

/** Strip a trailing corporate suffix for use inside a question. */
export function shortCompanyName(name: string): string {
  return name.replace(/,?\s+(Inc\.|Corporation)$/u, "");
}
