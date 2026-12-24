"use client";

/* Lesson 5 asks for a guess before showing the answer. Everything that would
   give the answer away is wrapped in <Spoiler> and stays hidden until the
   learner has cut the strip or pressed "Just show me". This is an interaction,
   not an animation, so reduced motion changes nothing here.

   The server always renders the full content. CSS hides spoilers only when
   <html data-motion> is set, which the head script does before first paint:
   a visitor without JavaScript can't cut anything, so they see everything. */

import { createContext, useCallback, useContext, useState, type ComponentProps, type ReactNode } from "react";

import styles from "./below.module.css";
import { PaperLesson } from "./paper-lesson";

const GateContext = createContext<(revealed: boolean) => void>(() => {});

export function AnswerGate({ children }: { children: ReactNode }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <GateContext.Provider value={setRevealed}>
      <div className={styles.gate} data-answer={revealed ? "shown" : "hidden"}>{children}</div>
    </GateContext.Provider>
  );
}

/** The lesson player, telling the page when the answer is out. */
export function GatedLesson(props: Omit<ComponentProps<typeof PaperLesson>, "onStep">) {
  const reveal = useContext(GateContext);
  const onStep = useCallback((index: number) => reveal(index > 0), [reveal]);
  return <PaperLesson {...props} onStep={onStep} />;
}

/** Content that gives the answer away: hidden until the cut. */
export function Spoiler({ children }: { children: ReactNode }) {
  return <div className={styles.spoiler} data-spoiler="">{children}</div>;
}

/** Shown in place of the hidden parts, only while they are hidden. */
export function SpoilerNote({ children }: { children: ReactNode }) {
  return <p className={styles.gateNote} data-spoiler-note="">{children}</p>;
}
