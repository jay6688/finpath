"use client";

import Link from "next/link";
import { Suspense, use, type ReactNode } from "react";

import { useLearningProgress } from "@/components/learning-progress-provider";
import { CheckupPaper } from "@/components/paper/checkup-paper";
import { Icon } from "@/components/paper/icons";
import paper from "@/components/paper/paper.module.css";
import { getLesson, lessonParts, lessonsInPart, type ConceptId, type LessonPartNumber } from "@/lib/lesson-catalog";
import { deriveConceptState, deriveHomeRecommendation, type ConceptProgressState } from "@/lib/learning-progress";
import type { CheckupSheet } from "@/lib/lesson-scenes/types";

import styles from "./home.module.css";

/** Read-only progress view. Pending until the browser's saved progress is read. */
function useProgressView() {
  const state = useLearningProgress();
  return {
    hydrated: state.isHydrated,
    stateOf: (id: ConceptId): ConceptProgressState | "pending" => (state.isHydrated ? deriveConceptState(id, state.progress) : "pending"),
    lineFilled: (part: number) =>
      state.isHydrated && lessonsInPart(part as LessonPartNumber).every((lesson) => state.progress.exploredConceptIds.includes(lesson.id)),
    recommendation: state.isHydrated ? deriveHomeRecommendation(state.progress) : null,
  };
}

/** The single primary call to action. Never treats an unhydrated visitor as new. */
export function PrimaryCta() {
  const { recommendation } = useProgressView();
  const words = !recommendation
    ? "Open the course"
    : recommendation.action === "Review"
      ? "Course complete: review your checkup"
      : `${recommendation.action} lesson ${getLesson(recommendation.conceptId).number}`;
  return (
    <Link className={styles.cta} href={recommendation?.href ?? "/learn"}>
      {words} <Icon name="next" />
    </Link>
  );
}

const stateWords: Record<ConceptProgressState | "pending", string> = { current: "Next up", explored: "Done", available: "", pending: "" };

/** One lesson on a list: its small desk, its question, and where the learner is with it. */
export function LessonCard({ id, goal = false, children }: { id: ConceptId; goal?: boolean; children: ReactNode }) {
  const { stateOf } = useProgressView();
  const lesson = getLesson(id);
  const state = stateOf(id);
  return (
    <Link className={styles.lesson} href={lesson.href} data-state={state} data-part={lesson.part ?? 6}>
      {children}
      <span className={styles.lessonWords}>
        <b>{lesson.question}</b>
        {goal ? <span className={styles.goal}>{lesson.title}: {lesson.shortGoal}</span> : null}
        <small>
          Lesson {lesson.number}
          {stateWords[state] ? <> · <strong>{stateWords[state]}</strong></> : null}
        </small>
      </span>
    </Link>
  );
}

const nothingYet: CheckupSheet = { fiscalYear: null, eps: null, lines: [null, null, null, null, null], sources: {} };

function SheetSoFar({ filled, children }: { filled: number | null; children: ReactNode }) {
  return (
    <div className={styles.sheet}>
      <div className={paper.printout}>
        <div className={paper.paper} />
        {children}
      </div>
      <p className={styles.filled} role="status">
        {filled === null ? "Reading your progress…" : `${filled} of 5 lines printed so far.`}
      </p>
    </div>
  );
}

function PrintedSheet({ sheet }: { sheet: Promise<CheckupSheet> }) {
  const { hydrated, lineFilled } = useProgressView();
  return (
    <SheetSoFar filled={hydrated ? lessonParts.filter((part) => lineFilled(part.number)).length : null}>
      <CheckupPaper
        sheet={use(sheet)}
        printed={lineFilled}
        lineFive={<>This line needs a price from you. Choose one in <a href={getLesson("capstone").href}>lesson 15</a>.</>}
      />
    </SheetSoFar>
  );
}

/** The learner's checkup so far: a finished part has its line printed, the others show their question. The count waits for the lines, so the two always agree. */
export function CheckupProgress({ sheet }: { sheet: Promise<CheckupSheet> }) {
  return (
    <Suspense fallback={<SheetSoFar filled={null}><CheckupPaper sheet={nothingYet} printed={() => false} /></SheetSoFar>}>
      <PrintedSheet sheet={sheet} />
    </Suspense>
  );
}
