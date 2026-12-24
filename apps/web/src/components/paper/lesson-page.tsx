/* The frame every lesson shares: its desk, what belongs under it, and the way
   to the next lesson on that lesson's own mat. */
import type { ReactNode } from "react";

import { getAdjacentLessons, getLesson, lessonQuestionFor, type ConceptId } from "@/lib/lesson-catalog";

import styles from "./below.module.css";
import { LessonLink } from "./lesson-link";
import { PageTransition } from "./page-transition";
import type { NextLesson } from "./paper-lesson";
import paper from "./paper.module.css";
import { SmallDesk } from "./small-desk";

/** Lessons whose pages accept ?company=; links carry the company along. */
const companyAware = new Set<ConceptId>([
  "business-model",
  "revenue",
  "revenue-growth",
  "balance-sheet",
  "cash-and-debt",
  "eps-and-share-count",
  "market-cap",
  "pe-ratio",
  "capstone",
]);

export const shortCompanyName = (name: string) => name.replace(/,?\s+(Inc\.|Corporation)$/u, "");

/** What the lesson player needs to know about its place in the course. */
export function playerProps(id: ConceptId, company?: { slug: string; name: string } | null): {
  lesson: { id: ConceptId; number: number; part: number | null; title: string; question: string };
  next: NextLesson;
} {
  const { number, part, title, ...lesson } = getLesson(id);
  const { next } = getAdjacentLessons(id);
  const query = company && next && companyAware.has(next.id) ? `?company=${company.slug}` : "";
  return {
    lesson: { id, number, part, title, question: company ? lessonQuestionFor(getLesson(id), shortCompanyName(company.name)) : lesson.question },
    next: next ? { href: `${next.href}${query}`, label: "Next lesson" } : { href: "/learn", label: "See all lessons" },
  };
}

export function LessonPage({
  id,
  player,
  companySlug,
  completes,
  children,
}: {
  id: ConceptId;
  player: ReactNode;
  companySlug?: string;
  completes?: ConceptId;
  children: ReactNode;
}) {
  const lesson = getLesson(id);
  const { previous, next } = getAdjacentLessons(id);
  const slugFor = (target: ConceptId) => (companyAware.has(target) ? companySlug : undefined);
  return (
    <PageTransition>
      <div>
        <section className={`${paper.desk} ${styles.top}`} data-desk="" data-topdesk="" data-part={lesson.part ?? 6} aria-label={`Lesson ${lesson.number}`}>
          <div className={paper.mat} data-mat="" />
          {player}
        </section>
        <div className={styles.more}>{children}</div>
        <nav aria-label="Lesson sequence">
          {next ? (
            <LessonLink href={next.href} companySlug={slugFor(next.id)} completes={completes} className={`${paper.desk} ${styles.next}`} part={next.part ?? 6}>
              <span className={paper.mat} />
              <span>
                <small>Next: lesson {next.number}</small>
                <strong>{next.question}</strong>
              </span>
              <SmallDesk id={next.id} query={slugFor(next.id)} plain />
            </LessonLink>
          ) : null}
          {previous ? (
            <LessonLink href={previous.href} companySlug={slugFor(previous.id)} className={styles.previous}>
              ← Lesson {previous.number}: {previous.question}
            </LessonLink>
          ) : null}
        </nav>
      </div>
    </PageTransition>
  );
}

/** The closed parts, one under the other. */
export function Folds({ children }: { children: ReactNode }) {
  return <div className={styles.folds}>{children}</div>;
}
