"use client";

/* Home's opening. Scrolling unrolls Apple's year; the words over it are ordinary
   text. three.js is fetched only here, after the headline has painted and the
   browser is idle. With reduced motion, without WebGL, or if anything goes
   wrong, the same year lies flat, already cut, at a normal page height. */

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import paper from "@/components/paper/paper.module.css";

import styles from "./home.module.css";
import type { RollYear } from "./roll-scene";

/** Which words lie over the paper at this point: 0 the headline, 1 what came in, 2 what was left. */
const wordsAt = (progress: number) => (progress < 0.16 ? 0 : progress < 0.32 ? null : progress < 0.76 ? 1 : 2);

const calm = () => document.documentElement.dataset.motion === "reduce";

export function PaperRoll({
  year,
  headline,
  cameIn,
  wasLeft,
  onDesk,
  flat,
}: {
  year: RollYear;
  headline: ReactNode;
  cameIn: ReactNode;
  wasLeft: ReactNode;
  /** The pieces in words, for people who don't see the paper. */
  onDesk: string[];
  /** The strip lying flat and cut. */
  flat: ReactNode;
}) {
  const pull = useRef<HTMLElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [look, setLook] = useState<"roll" | "flat">("roll");
  const [drawn, setDrawn] = useState(false);
  const [words, setWords] = useState<0 | 1 | 2 | null>(0);
  const [moved, setMoved] = useState(false);

  const progress = useCallback(() => {
    const rect = pull.current?.getBoundingClientRect();
    const length = rect ? rect.height - innerHeight : 0;
    return rect && length > 10 ? Math.min(1, Math.max(0, -rect.top / length)) : 0;
  }, []);

  useEffect(() => {
    if (look !== "roll") return;
    let stop: (() => void) | undefined;
    let ended = false;
    let started = false;
    let idle = 0;

    const start = async () => {
      if (ended || started || calm() || !canvas.current || !box.current) return;
      started = true;
      try {
        const { unrollYear } = await import("./roll-scene");
        if (ended || calm() || !canvas.current || !box.current) return;
        const end = await unrollYear(canvas.current, box.current, year, {
          progress,
          onProgress: (at) => {
            setWords(wordsAt(at));
            setMoved(at > 0.02);
          },
          onLost: () => {
            console.warn("The roll lies flat: the browser took its 3D drawing away.");
            setLook("flat");
          },
          wordsEnd: () =>
            Math.max(0, ...[...(box.current?.querySelectorAll<HTMLElement>("[data-words=over]") ?? [])].map((node) => node.offsetTop + node.offsetHeight)),
        });
        if (ended) end();
        else {
          stop = end;
          setDrawn(true);
        }
      } catch (reason) {
        if (ended) return;
        console.warn("The roll lies flat:", reason);
        setLook("flat");
      }
    };

    const whenIdle = () => {
      if (typeof requestIdleCallback === "function") idle = requestIdleCallback(() => void start(), { timeout: 2500 });
      else idle = window.setTimeout(() => void start(), 300);
    };
    if (document.readyState === "complete") whenIdle();
    else addEventListener("load", whenIdle, { once: true });
    // Motion can be switched back on from the Display menu.
    const switched = new MutationObserver(() => void start());
    switched.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
    return () => {
      ended = true;
      removeEventListener("load", whenIdle);
      if (typeof cancelIdleCallback === "function") cancelIdleCallback(idle);
      else window.clearTimeout(idle);
      switched.disconnect();
      stop?.();
    };
  }, [look, progress, year]);

  // Shown once: next to the button on a phone, in the corner on a wide screen.
  const pullMe = (
    <p className={styles.pullMe} data-off={moved || !drawn || undefined} aria-hidden="true">
      Scroll to unroll the year
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4v15M6 13l6 6 6-6" /></svg>
    </p>
  );

  return (
    <section
      ref={pull}
      className={`${paper.desk} ${styles.pull}`}
      data-topdesk=""
      data-part={1}
      data-look={look}
      data-drawn={drawn || undefined}
      aria-label="Apple’s year on one roll of paper"
    >
      <div className={paper.mat} />
      <div ref={box} className={styles.opening}>
        <canvas ref={canvas} className={styles.canvas} aria-hidden="true" />
        {/* Focus can reach the button after it has faded: bring it back. */}
        <div className={styles.words} data-words="first" data-on={words === 0 || undefined} onFocusCapture={() => progress() > 0.1 && scrollTo({ top: 0 })}>
          {headline}
          {pullMe}
        </div>
        <div className={styles.words} data-words="over" data-on={words === 1 || undefined}>{cameIn}</div>
        <div className={styles.words} data-words="over" data-on={words === 2 || undefined}>{wasLeft}</div>
        <ul className="sr-only" aria-label="The pieces on the desk">{onDesk.map((row) => <li key={row}>{row}</li>)}</ul>
        {pullMe}
      </div>
      <div className={styles.flat}>{flat}</div>
    </section>
  );
}
