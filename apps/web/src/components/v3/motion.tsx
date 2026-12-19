"use client";

/* Shared motion for V3.1 (spec §3). Rules every hero animation follows:
   - one hero per page; plays once when it scrolls into view; never loops;
   - a click or any key while it plays jumps to the last state;
   - a Replay button after it finishes;
   - every number is also written as static text, so nothing depends on motion;
   - reduced motion (system setting or the site's switch) shows the last state;
   - only transform and opacity move.
   The server renders the last state. CSS hides the animated parts only when
   <html data-motion="full"> and the stage is still pending, so a visitor with
   reduced motion, or without JavaScript, never sees an empty or flashing hero. */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  ViewTransition,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";

import { useReducedMotion } from "@/components/display-preferences";

import { formatBillions, formatPerHundred } from "./format";
import styles from "./motion.module.css";

/** Durations in ms; the same three steps as --motion-fast/base/slow in styles/theme.css. */
export const motionMs = { fast: 150, base: 300, slow: 600 } as const;
/** Quick start, slow stop (matches --motion-ease). */
export const motionEase = [0.2, 0, 0, 1] as const;

/* ---------------- a small number tween (no animation library) ---------------- */

/** The CSS cubic-bezier curve as a function: elapsed time 0…1 → progress 0…1. */
export function cubicBezier([x1, y1, x2, y2]: readonly [number, number, number, number]) {
  const at = (a: number, b: number, t: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    // Find the curve point whose x is the elapsed time (20 halvings: far below a pixel).
    let low = 0;
    let high = 1;
    let t = x;
    for (let i = 0; i < 20; i += 1) {
      t = (low + high) / 2;
      if (at(x1, x2, t) < x) low = t;
      else high = t;
    }
    return at(y1, y2, t);
  };
}

const ease = cubicBezier(motionEase);

/**
 * Moves a number from `from` to `to` over `duration` ms, one value per
 * animation frame. `stop()` halts it; the caller then shows the exact final value.
 */
export function tween(
  from: number,
  to: number,
  duration: number,
  onUpdate: (value: number) => void,
  onComplete: () => void,
): { stop: () => void } {
  let frame = 0;
  let start: number | null = null;
  const step = (now: number) => {
    if (start === null) start = now;
    const progress = Math.min(1, (now - start) / duration);
    if (progress >= 1) {
      onComplete();
      return;
    }
    onUpdate(from + (to - from) * ease(progress));
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
  return { stop: () => cancelAnimationFrame(frame) };
}

const copy = {
  replay: "Replay",
  next: "Next",
  step: (current: number, total: number) => `Step ${current} of ${total}`,
  skipHint: "Tap the chart to skip to the end.",
};

/** The page's actual motion setting, as the head script wrote it on <html>. */
const motionIsReduced = () => document.documentElement.getAttribute("data-motion") !== "full";

/* ---------------- the stage ---------------- */

export type StageStatus = "pending" | "playing" | "done";

export type Stage = {
  /** How many steps have been revealed (0 … total). */
  reached: number;
  total: number;
  status: StageStatus;
  reduced: boolean;
  skip: () => void;
  replay: (all?: boolean) => void;
  next: () => void;
  /** Reveal up to step n (never goes back: each step plays once). */
  reach: (n: number) => void;
  ref: (node: HTMLElement | null) => void;
};

/**
 * Drives one hero animation. `autoplay` plays every step in a row once the
 * stage is in view; without it only step 1 plays and the reader moves on with
 * Next (phones) or by scrolling (desktop scrolly layout).
 */
export function useStage(total: number, { autoplay = true }: { autoplay?: boolean } = {}): Stage {
  const reduced = useReducedMotion();
  const [reached, setReached] = useState(total);
  const [status, setStatus] = useState<StageStatus>("pending");
  const [node, setNode] = useState<HTMLElement | null>(null);
  const timers = useRef<number[]>([]);
  const started = useRef(false);

  const clear = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  };

  const runFrom = useCallback(
    (from: number, all: boolean) => {
      clear();
      setStatus("playing");
      setReached(from);
      const last = all ? total : Math.max(from + 1, 1);
      for (let step = from + 1; step <= last; step += 1) {
        timers.current.push(
          window.setTimeout(() => {
            setReached((value) => Math.max(value, step));
          }, 40 + (step - from - 1) * motionMs.slow),
        );
        // "done" once the last step has finished moving, so a tap until then still skips.
        if (step === total) {
          timers.current.push(window.setTimeout(() => setStatus("done"), 40 + (step - from) * motionMs.slow + 100));
        }
      }
      // Partly revealed (Next / scroll still to come) counts as playing: a tap skips to the end.
    },
    [total],
  );

  // Reduced motion: always the last state, at once. `reduced` is also true
  // for the hydration render (the server can't know), so check the page's
  // real setting: otherwise a stage below the fold was marked finished
  // before the reader ever reached it, and never played on scroll.
  useEffect(() => {
    if (!reduced || !motionIsReduced()) return;
    clear();
    setReached(total);
    setStatus("done");
  }, [reduced, total]);

  // Play once, the first time the stage is properly in view: most of it on
  // screen (or, for a stage taller than the screen, half the screen filled).
  // Starting at the first visible sliver played step 1 below the fold on
  // phones, so readers arrived at an already finished, static step.
  useEffect(() => {
    if (reduced || !node || started.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const seen = entries.some(
          (entry) =>
            entry.isIntersecting &&
            (entry.intersectionRatio >= 0.6 || entry.intersectionRect.height >= window.innerHeight * 0.5),
        );
        if (seen && !started.current && document.visibilityState === "visible") {
          started.current = true;
          observer.disconnect();
          runFrom(0, autoplay);
        }
      },
      { threshold: [0, 0.2, 0.4, 0.6, 0.8, 1] },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [autoplay, node, reduced, runFrom]);

  useEffect(() => clear, []);

  const skip = useCallback(() => {
    clear();
    started.current = true;
    setReached(total);
    setStatus("done");
  }, [total]);

  /** Back to the start. `all`: play every step in a row; otherwise step 1 only, then Next. */
  const replay = useCallback(
    (all = true) => {
      if (reduced) return;
      started.current = true;
      clear();
      setStatus("playing");
      setReached(0);
      // Two frames at 0 so the parts are hidden before they animate back in.
      requestAnimationFrame(() => requestAnimationFrame(() => runFrom(0, all)));
    },
    [reduced, runFrom],
  );

  const reach = useCallback(
    (n: number) => {
      if (reduced) return;
      started.current = true;
      setReached((value) => {
        const target = Math.min(total, Math.max(value, n));
        if (target === total) setStatus("done");
        else setStatus((current) => (current === "pending" ? "playing" : current));
        return target;
      });
    },
    [reduced, total],
  );

  const next = useCallback(() => reach(reached + 1), [reach, reached]);

  return { reached, total, status, reduced, skip, replay, next, reach, ref: setNode };
}

/**
 * The frame around a hero figure: skips on click or any key while playing,
 * and exposes the state to CSS as data-play / data-step.
 */
export function StageFrame({
  stage,
  label,
  children,
  className,
}: {
  stage: Stage;
  /** What the figure shows, for assistive technology (the static text says the numbers). */
  label: string;
  children: ReactNode;
  className?: string;
}) {
  const onKeyDown = (event: ReactKeyboardEvent) => {
    if (stage.status === "playing") stage.skip();
    else if (event.key === "Enter" || event.key === " ") stage.skip();
  };
  return (
    <div
      ref={stage.ref}
      className={`${styles.frame} ${className ?? ""}`}
      data-play={stage.status}
      data-step={stage.reached}
      role="group"
      aria-label={label}
      tabIndex={0}
      onClick={() => {
        if (stage.status !== "done") stage.skip();
      }}
      onKeyDown={onKeyDown}
    >
      {children}
    </div>
  );
}

/** Phones step through a story with Next; desktop scrolls through it. */
const isPhone = () => window.matchMedia("(max-width: 63.99rem)").matches;

export function ReplayButton({ stage, stepwise = false }: { stage: Stage; stepwise?: boolean }) {
  // Always rendered (hidden by CSS under reduced motion), so it never pops in after hydration.
  // `stepwise`: on a phone, Replay goes back to step 1 and the reader moves on with Next.
  return (
    <button
      type="button"
      className={styles.replay}
      onClick={() => stage.replay(!(stepwise && isPhone()))}
      disabled={stage.status !== "done"}
      aria-label={`${copy.replay} the animation`}
    >
      <span aria-hidden="true">↻</span> {copy.replay}
    </button>
  );
}

/** A part that appears at step `at`. Moves only with transform and opacity. */
export function Reveal({
  stage,
  at,
  children,
  as: Tag = "div",
  className,
  variant = "rise",
}: {
  stage: Stage;
  at: number;
  children: ReactNode;
  as?: "div" | "g" | "span" | "li";
  className?: string;
  variant?: "rise" | "grow-x" | "grow-y" | "grow-down" | "fade";
}) {
  const on = stage.reached >= at;
  return (
    <Tag className={`${styles.anim} ${styles[`anim_${variant}`] ?? ""} ${className ?? ""}`} data-anim="" data-on={on || undefined}>
      {children}
    </Tag>
  );
}

/* ---------------- step-by-step layout ---------------- */

/**
 * Desktop: the figure stays put (sticky) while step texts scroll past and
 * reveal the figure one step at a time. Phone: figure on top, step texts
 * below with a Next button. Every step text stays in the DOM once reached,
 * so the words carry the full story without the animation.
 */
export function StepStory({
  stage,
  figure,
  steps,
  label,
}: {
  stage: Stage;
  figure: ReactNode;
  steps: ReactNode[];
  label: string;
}) {
  const stepRefs = useRef<(HTMLLIElement | null)[]>([]);
  const listId = useId();

  useEffect(() => {
    if (stage.reduced) return;
    const desktop = window.matchMedia("(min-width: 64rem)");
    if (!desktop.matches) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const index = stepRefs.current.indexOf(entry.target as HTMLLIElement);
          if (index >= 0) stage.reach(index + 1);
        }
      },
      { rootMargin: "-40% 0px -40% 0px" },
    );
    stepRefs.current.forEach((node) => node && observer.observe(node));
    return () => observer.disconnect();
  }, [stage.reach, stage.reduced]);

  const shown = stage.status === "pending" ? stage.total : stage.reached;

  return (
    <div className={styles.story}>
      <div className={styles.storyFigure}>
        <StageFrame stage={stage} label={label}>
          {figure}
        </StageFrame>
        <div className={styles.controls}>
          {stage.reached < stage.total && stage.status !== "pending" && !stage.reduced ? (
            <>
              <button type="button" className={styles.next} onClick={stage.next} aria-controls={listId}>
                {copy.next}
              </button>
              <span className={styles.stepCount}>{copy.step(Math.max(stage.reached, 1), stage.total)}</span>
            </>
          ) : null}
          <ReplayButton stage={stage} stepwise />
        </div>
      </div>
      <ol className={styles.storySteps} id={listId} aria-live="polite">
        {steps.map((step, index) => (
          <li
            key={index}
            ref={(node) => {
              stepRefs.current[index] = node;
            }}
            className={styles.storyStep}
            data-reached={index < shown || undefined}
          >
            <p className={styles.storyText}>{step}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ---------------- numbers ---------------- */

export type NumberFormat = "billions" | "perHundred";

/* A count-up hero (lesson 2): tap to skip, Replay to count again. */
type CountControl = { replayToken: number; skipToken: number; running: boolean; setRunning: (value: boolean) => void };
const CountContext = createContext<CountControl | null>(null);

export function CountStage({ children, label }: { children: ReactNode; label: string }) {
  const [replayToken, setReplayToken] = useState(0);
  const [skipToken, setSkipToken] = useState(0);
  const [running, setRunning] = useState(false);
  return (
    <CountContext.Provider value={{ replayToken, skipToken, running, setRunning }}>
      <div
        className={styles.frame}
        role="group"
        aria-label={label}
        onClick={() => running && setSkipToken((value) => value + 1)}
        onKeyDown={() => running && setSkipToken((value) => value + 1)}
      >
        {children}
      </div>
      {/* Always rendered; hidden by CSS under reduced motion (no shift after hydration). */}
      <div className={styles.controls}>
          <button
            type="button"
            className={styles.replay}
            disabled={running}
            onClick={() => setReplayToken((value) => value + 1)}
            aria-label={`${copy.replay} the count`}
          >
            <span aria-hidden="true">↻</span> {copy.replay}
          </button>
        </div>
    </CountContext.Provider>
  );
}

const formatters: Record<NumberFormat, (value: number) => string> = {
  billions: (value) => formatBillions(value),
  perHundred: (value) => formatPerHundred(value),
};

/**
 * A number that counts up once (when `play` turns true) and morphs to a new
 * value when `value` changes. Screen readers only ever get the final,
 * formatted value; the moving digits are hidden from them. The last frame is
 * exactly the formatted final value.
 */
export function AnimatedNumber({
  value,
  format,
  play: playProp,
  countFrom = 0,
}: {
  value: number;
  format: NumberFormat;
  /** Count up from `countFrom` the first time this turns true. Left out: counts up when it scrolls into view. */
  play?: boolean;
  countFrom?: number;
}) {
  const reduced = useReducedMotion();
  const text = formatters[format](value);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const shownRef = useRef<HTMLSpanElement>(null);
  const current = useRef<number | null>(null);
  const played = useRef(false);
  const [seen, setSeen] = useState(false);
  const [count, setCount] = useState<"pending" | "running" | "done">("pending");
  const play = playProp ?? seen;
  const control = useContext(CountContext);
  const replayToken = control?.replayToken ?? 0;
  const skipToken = control?.skipToken ?? 0;
  const setRunning = control?.setRunning;
  const lastReplay = useRef(0);
  const controlsRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    setRunning?.(count === "running");
  }, [count, setRunning]);

  useEffect(() => {
    if (playProp !== undefined || reduced || !wrapRef.current) return;
    // Counts once the whole number is on screen, not at its first visible pixel.
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.9)) {
          setSeen(true);
          observer.disconnect();
        }
      },
      { threshold: [0, 0.9, 1] },
    );
    observer.observe(wrapRef.current);
    return () => observer.disconnect();
  }, [playProp, reduced]);

  useLayoutEffect(() => {
    const node = shownRef.current;
    if (!node) return;
    const final = formatters[format](value);
    const setText = (latest: number, done = false) => {
      node.textContent = done ? final : formatters[format](latest);
    };

    if (reduced) {
      // Hydration render (server value): wait for the real setting instead of
      // marking the count as already played.
      if (!motionIsReduced()) return;
      current.current = value;
      played.current = true;
      setText(value, true);
      setCount("done");
      return;
    }

    let from: number | null = null;
    let morph = false;
    if (replayToken !== lastReplay.current) {
      lastReplay.current = replayToken;
      played.current = false;
    }
    if (!played.current) {
      if (!play) return;
      played.current = true;
      from = countFrom;
    } else if (current.current !== null && current.current !== value) {
      from = current.current;
      morph = true;
    }
    current.current = value;
    if (from === null) {
      setText(value, true);
      setCount("done");
      return;
    }
    setText(from);
    setCount("running");
    // A first count-up takes the slow step; a new value (another company) morphs in the base step.
    const controls = tween(
      from,
      value,
      morph ? motionMs.base : motionMs.slow,
      (latest) => setText(latest),
      () => {
        setText(value, true);
        setCount("done");
      },
    );
    controlsRef.current = controls;
    return () => {
      controls.stop();
      controlsRef.current = null;
      setText(value, true);
    };
  }, [countFrom, format, play, reduced, value, replayToken]);

  // A tap while counting jumps straight to the final value.
  useEffect(() => {
    if (skipToken === 0) return;
    setCount((state) => {
      if (state !== "running") return state;
      controlsRef.current?.stop();
      if (shownRef.current) shownRef.current.textContent = formatters[format](value);
      return "done";
    });
  }, [format, skipToken, value]);

  return (
    <span className={styles.number} ref={wrapRef} data-count={count}>
      <span className={styles.srOnly}>{text}</span>
      <span aria-hidden="true" className={styles.sizer}>
        {text}
      </span>
      <span aria-hidden="true" ref={shownRef} suppressHydrationWarning>
        {text}
      </span>
    </span>
  );
}

/* ---------------- source popover ---------------- */

export type Provenance = {
  /** e.g. "Apple reported" or "FinPath calculated". */
  role: string;
  lines: string[];
  href?: string;
  hrefLabel?: string;
};

/**
 * Tap or click a number to see where it comes from. Opens in 150ms, closes on
 * Escape, a second tap, or a tap elsewhere. It is anchored to the number, so
 * nothing around it moves.
 */
export function SourcePopover({ provenance, children }: { provenance: Provenance; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const wrapRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <span className={styles.sourceWrap} ref={wrapRef}>
      <button
        ref={buttonRef}
        type="button"
        className={styles.sourceButton}
        aria-expanded={open}
        aria-controls={id}
        onClick={(event) => {
          event.stopPropagation();
          setOpen((value) => !value);
        }}
      >
        {children}
        <span className={styles.srOnly}> — show where this number comes from</span>
      </button>
      <span id={id} role="note" className={styles.sourcePanel} data-open={open || undefined} hidden={!open}>
        <strong>{provenance.role}</strong>
        {provenance.lines.map((line) => (
          <span key={line}>{line}</span>
        ))}
        {provenance.href ? (
          <a href={provenance.href} target="_blank" rel="noreferrer">
            {provenance.hrefLabel ?? "SEC filing"}
          </a>
        ) : null}
      </span>
    </span>
  );
}

export const motionCopy = copy;

/* ---------------- page transitions ---------------- */

/**
 * A short fade with a slight rise when moving to another page (≤300ms).
 * Uses React's <ViewTransition>, which Next.js 16 runs on navigations. Without
 * browser support the page simply switches. Changing only the company on the
 * same page is not a page change, so it doesn't fade; numbers morph instead.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="page-fade" exit="page-fade" default="none">
      {children}
    </ViewTransition>
  );
}
