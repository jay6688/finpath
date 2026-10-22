"use client";

import Link from "next/link";

import { useLearningProgress } from "@/components/learning-progress-provider";
import { getAdjacentLessons, type ConceptId } from "@/lib/lesson-catalog";

import styles from "./v3.module.css";

// Lessons whose pages accept ?company=; the pager carries the selection along.
const companyAwareLessons = new Set<ConceptId>([
  "revenue",
  "revenue-growth",
  "balance-sheet",
  "cash-and-debt",
  "eps-and-share-count",
  "market-cap",
  "pe-ratio",
  "business-model",
  "capstone",
]);

/**
 * Previous / next lesson in canonical order. `completeCurrentOnNext` keeps the
 * V2 rule for lessons (Revenue) whose completion point is moving on.
 */
export function LessonPager({
  conceptId,
  companySlug,
  completeCurrentOnNext = false,
}: {
  conceptId: ConceptId;
  companySlug?: string;
  completeCurrentOnNext?: boolean;
}) {
  const { markExplored } = useLearningProgress();
  const { previous, next } = getAdjacentLessons(conceptId);
  const query = companySlug ? `?company=${companySlug}` : "";
  const hrefFor = (lesson: NonNullable<typeof previous>) =>
    companyAwareLessons.has(lesson.id) ? `${lesson.href}${query}` : lesson.href;

  return (
    <nav className={styles.pager} aria-label="Lesson sequence">
      {previous ? (
        <Link href={hrefFor(previous)}>
          <small>← Lesson {previous.number}</small>
          {previous.question}
        </Link>
      ) : (
        <span />
      )}
      {next ? (
        <Link
          href={hrefFor(next)}
          className={styles.pagerNext}
          onClick={() => {
            if (completeCurrentOnNext) markExplored([conceptId]);
          }}
        >
          <small>Lesson {next.number} →</small>
          {next.question}
        </Link>
      ) : null}
    </nav>
  );
}
