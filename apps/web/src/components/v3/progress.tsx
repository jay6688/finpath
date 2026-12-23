"use client";

import Link from "next/link";

import { useLearningProgress } from "@/components/learning-progress-provider";
import {
  lessonCatalog,
  lessonParts,
  lessonsInPart,
  type LessonDefinition,
  type LessonPartNumber,
} from "@/lib/lesson-catalog";
import {
  deriveConceptState,
  deriveHomeRecommendation,
  type ConceptProgressState,
} from "@/lib/learning-progress";

import styles from "./v3.module.css";

/** Read-only progress view. Pending until the browser's saved progress is read. */
function useProgressView() {
  const state = useLearningProgress();
  return {
    hydrated: state.isHydrated,
    stateOf: (lesson: LessonDefinition): ConceptProgressState | "pending" =>
      state.isHydrated ? deriveConceptState(lesson.id, state.progress) : "pending",
    lineFilled: (part: LessonPartNumber) =>
      state.isHydrated && lessonsInPart(part).every((lesson) => state.progress.exploredConceptIds.includes(lesson.id)),
    recommendation: state.isHydrated ? deriveHomeRecommendation(state.progress) : null,
  };
}

/** The single primary call to action. Never treats an unhydrated visitor as new. */
export function PrimaryCta() {
  const { recommendation } = useProgressView();
  if (!recommendation) {
    return (
      <Link className={styles.cta} href="/learn">
        Open the course
      </Link>
    );
  }
  if (recommendation.action === "Review") {
    return (
      <Link className={styles.cta} href={recommendation.href}>
        Course complete: review your checkup
      </Link>
    );
  }
  return (
    <Link className={styles.cta} href={recommendation.href}>
      {recommendation.action}: {recommendation.title}
    </Link>
  );
}

export function CheckupProgress() {
  const { hydrated, lineFilled } = useProgressView();
  const filled = hydrated ? lessonParts.filter((part) => lineFilled(part.number)).length : null;

  return (
    <>
      <p className={styles.progressNote}>
        <b>{filled === null ? "–" : filled}/5</b>
        <span>{filled === null ? "Reading your progress…" : "lines filled in so far"}</span>
      </p>
      {/* Progress map: filled lines slide in once your saved progress is read (motion 14). */}
      <div className={styles.progressMeter} aria-hidden="true">
        {lessonParts.map((part, index) => (
          <span
            key={part.number}
            data-filled={lineFilled(part.number) || undefined}
            style={{ ["--i" as string]: index }}
          />
        ))}
      </div>
      <ol className={styles.checkup}>
        {lessonParts.map((part) => (
          <li key={part.number} className={styles.checkupRow}>
            <span className={styles.checkupNo} aria-hidden="true">{part.number}</span>
            <span className={styles.checkupQ}>
              {part.question}
              <small>Lessons {lessonsInPart(part.number).map((lesson) => lesson.number).join(", ")}</small>
            </span>
            {lineFilled(part.number) ? (
              <span className={styles.checkupDone}>Filled</span>
            ) : (
              <span className={styles.checkupBlank} aria-label="Not filled yet" />
            )}
          </li>
        ))}
      </ol>
    </>
  );
}

const stateLabel: Record<ConceptProgressState | "pending", string> = {
  current: "Next up",
  explored: "Done",
  available: "",
  pending: "",
};

/** Lessons grouped by part. Only the next lesson is emphasised. */
export function LessonParts({ showGoals = false }: { showGoals?: boolean }) {
  const { stateOf } = useProgressView();
  const groups = [
    ...lessonParts.map((part) => ({
      key: `part-${part.number}`,
      title: `Part ${part.number}: ${part.question}`,
      lessons: lessonsInPart(part.number),
    })),
    { key: "finish", title: "Finish", lessons: lessonCatalog.filter((lesson) => lesson.part === null) },
  ];

  return (
    <div className={styles.parts}>
      {groups.map((group) => (
        <section key={group.key} className={styles.part} aria-label={group.title}>
          <h3>{group.title}</h3>
          <ol>
            {group.lessons.map((lesson) => {
              const state = stateOf(lesson);
              return (
                <li key={lesson.id}>
                  <Link className={styles.lessonLink} href={lesson.href} data-state={state}>
                    <span>{String(lesson.number).padStart(2, "0")}</span>
                    <span>
                      {lesson.question}
                      {showGoals ? <small className={styles.lessonGoal}>{lesson.title}: {lesson.shortGoal}</small> : null}
                    </span>
                    <span className={styles.stateTag}>{stateLabel[state]}</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
