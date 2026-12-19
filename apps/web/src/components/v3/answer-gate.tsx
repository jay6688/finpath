"use client";

/* Lesson 5 asks for a guess before showing the answer. Everything that would
   give the answer away is wrapped in <Spoiler> and stays hidden until the
   learner presses Reveal or Show me. This is an interaction, not an
   animation, so reduced motion changes nothing here.

   The server always renders the full content. CSS hides spoilers only when
   <html data-motion> is set, which the head script does before first paint:
   a visitor without JavaScript can't press Reveal, so they see everything. */

import { createContext, useContext, useState, type ReactNode } from "react";

import styles from "./answer-gate.module.css";

type Gate = { revealed: boolean; reveal: () => void };
const GateContext = createContext<Gate | null>(null);

export function AnswerGate({ children }: { children: ReactNode }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <GateContext.Provider value={{ revealed, reveal: () => setRevealed(true) }}>
      <div className={styles.gate} data-answer={revealed ? "shown" : "hidden"}>
        {children}
      </div>
    </GateContext.Provider>
  );
}

/** The gate around this part of the page, if there is one. */
export function useAnswerGate(): Gate | null {
  return useContext(GateContext);
}

/** Content that gives the answer away: hidden until the reveal. */
export function Spoiler({ children }: { children: ReactNode }) {
  return (
    <div className={styles.spoiler} data-spoiler="">
      {children}
    </div>
  );
}

/** Shown in place of the hidden parts, only while they are hidden. */
export function SpoilerNote({ children }: { children: ReactNode }) {
  return (
    <p className={styles.note} data-spoiler-note="">
      {children}
    </p>
  );
}
