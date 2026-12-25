"use client";

/* Plays one lesson: a card with one or two sentences and one button, and the
   desk where the paper moves. The plan (sentences, figures, scenes) was built on
   the server from the filing; this component only knows which step is showing
   and what the learner did. Nothing the learner guesses is saved. */

import Link from "next/link";
import { Suspense, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { useLearningProgress } from "@/components/learning-progress-provider";
import { roundedGapNote, roundedSumNote } from "@/components/v3/format";
import { lessonsInPart, type ConceptId, type LessonPartNumber } from "@/lib/lesson-catalog";
import { deskRows } from "@/lib/lesson-scenes/desk-words";
import { toGo } from "@/lib/lesson-scenes/to-go";
import { applyLive, liveFacts, liveValue, newLearner, toldSentence, type LearnerState } from "@/lib/lesson-scenes/live";
import type { CheckupSheet, LessonPlan, LiveValue, Step } from "@/lib/lesson-scenes/types";

import { CheckupPaper } from "./checkup-paper";
import { Icon } from "./icons";
import styles from "./lesson.module.css";
import paper from "./paper.module.css";
import { PaperStage } from "./paper-stage";
import { RichText } from "./rich";
import { toDeskTop, useSteadyDesk } from "./steady-desk";

export type NextLesson = { href: string; label: string };

/** The step that takes this one's place when the company changes. */
function sameStep(plan: LessonPlan, from: { step: Step; index: number }): number {
  const { step, index } = from;
  const ids = plan.steps.map((item) => item.id);
  const exact = ids.indexOf(step.id);
  if (exact >= 0) return exact;
  const alike = plan.steps.findIndex((item) => item.like?.includes(step.id) || step.like?.includes(item.id));
  return alike >= 0 ? alike : Math.min(index, plan.steps.length - 1);
}

const inControl = (target: EventTarget | null) =>
  target instanceof Element && Boolean(target.closest("input, select, textarea, [popover], [data-menu], [contenteditable]"));

function Sheet({ promise, printed, fresh, price }: { promise: Promise<CheckupSheet>; printed: (part: number) => boolean; fresh: number; price: number }) {
  const sheet = use(promise);
  const fill = (value: LiveValue) => liveValue(value, { ...newLearner, price }, { eps: sheet.eps });
  return <CheckupPaper sheet={sheet} printed={printed} fresh={fresh} fill={fill} />;
}

export function PaperLesson({
  lesson,
  plan,
  sheet,
  switcher,
  unavailable,
  next,
  onHome = false,
  onStep,
}: {
  lesson: { id: ConceptId; number: number; part: number | null; title: string; question: string };
  /** Null when this company's records can't be shown. */
  plan: LessonPlan | null;
  /** The five Apple lines, for lessons that close a part. */
  sheet?: Promise<CheckupSheet>;
  switcher?: ReactNode;
  unavailable?: ReactNode;
  next: NextLesson;
  /** "Try one now" on Home: no lesson number, and a heading that is not the page's own. */
  onHome?: boolean;
  /** Told which step is showing (lesson 5 keeps its answer hidden until the cut). */
  onStep?: (index: number) => void;
}) {
  const { isHydrated, progress, markExplored } = useLearningProgress();
  const [learner, setLearner] = useState<LearnerState>(newLearner);
  const [at, setAt] = useState<{ step: Step | null; index: number; forward: boolean; round: number }>({
    step: plan?.steps[0] ?? null,
    index: 0,
    forward: true,
    round: 0,
  });
  const [nudge, setNudge] = useState("");
  const [answer, setAnswer] = useState<{ key: string; choice: number } | null>(null);
  const action = useRef<HTMLButtonElement>(null);
  const onward = useRef<HTMLAnchorElement>(null);
  const card = useRef<HTMLElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const hadFocus = useRef(false);

  // Another company: keep the step that means the same thing.
  const index = plan && at.step ? (plan.steps[at.index] === at.step ? at.index : sameStep(plan, { step: at.step, index: at.index })) : 0;
  const step = plan?.steps[index] ?? null;
  const switched = plan !== null && step !== at.step;
  const total = plan?.steps.length ?? 0;
  const last = plan !== null && index === total - 1;

  const facts = useMemo(() => liveFacts(plan?.steps ?? []), [plan]);
  const fill = (value: LiveValue) => liveValue(value, learner, facts);
  const scene = useMemo(() => (step ? applyLive(step.scene, step.live, learner) : null), [step, learner]);

  const answerKey = `${plan?.company.ticker}:${step?.id}:${at.round}`;
  const picked = answer?.key === answerKey ? answer.choice : null;
  const correct = Boolean(step?.check && picked === step.check.answer);
  const waiting = Boolean((step?.guess && learner.choice === null) || (step?.check && !correct));

  const reply = nudge || (step?.check && picked !== null ? (correct ? step.check.yes : step.check.no) : "");
  useSteadyDesk(root, reply);

  const go = useCallback(
    (to: number, forward: boolean) => {
      if (!plan) return;
      const target = Math.max(0, Math.min(plan.steps.length - 1, to));
      hadFocus.current = document.activeElement === action.current;
      setNudge("");
      setAt((now) => ({ step: plan.steps[target], index: target, forward, round: now.round }));
      card.current?.scrollTo({ top: 0 });
      if (!onHome && root.current && "grown" in root.current.dataset) toDeskTop();
      onStep?.(target);
    },
    [plan, onHome, onStep],
  );

  const press = useCallback(() => {
    if (!step || last) return;
    if (waiting) {
      setNudge(step.check ? (picked === null ? "Pick an answer first." : "") : "Pick one first. A wrong guess is fine.");
      return;
    }
    if (step.guess || step.slider?.sets === "guess") setLearner((now) => ({ ...now, skipped: false }));
    go(index + 1, true);
  }, [go, index, last, picked, step, waiting]);

  const show = () => {
    setLearner((now) => ({ ...now, choice: null, skipped: true }));
    go(index + 1, true);
  };

  const again = () => {
    if (!plan) return;
    setLearner(newLearner);
    setAnswer(null);
    setNudge("");
    setAt((now) => ({ step: plan.steps[0], index: 0, forward: true, round: now.round + 1 }));
    onStep?.(0);
    // "Start again" is gone now; the next useful thing is the action button.
    requestAnimationFrame(() => action.current?.focus({ preventScroll: true }));
  };

  // The last step needs a right answer first, so getting here is finishing the lesson.
  useEffect(() => {
    if (last && !onHome && isHydrated && lesson.part !== null) markExplored([lesson.id]);
  }, [last, onHome, isHydrated, lesson.id, lesson.part, markExplored]);

  // The button becomes a link on the last step: keep the keyboard where it was.
  useEffect(() => {
    if (last && hadFocus.current) onward.current?.focus({ preventScroll: true });
    hadFocus.current = false;
  }, [last]);

  useEffect(() => {
    if (onHome) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented || inControl(event.target)) return;
      if (document.querySelector("[popover]:popover-open, [data-menu]:is([data-open], [open])")) return;
      if (event.key === "ArrowRight") press();
      if (event.key === "ArrowLeft" && index > 0) go(index - 1, false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [go, index, onHome, press]);

  const Heading = onHome ? "h2" : "h1";
  const question = plan?.question ?? lesson.question;
  const printing = step?.prints;
  const finished = (part: number) =>
    part === printing ||
    (isHydrated && lessonsInPart(part as LessonPartNumber).every((item) => progress.exploredConceptIds.includes(item.id)));
  const left = [1, 2, 3, 4, 5].filter((part) => !finished(part)).length;
  const closing = !onHome && Boolean(step?.check || last || step?.id === "say");
  const told = step?.told && plan
    ? plan.steps[0].slider ? (learner.skipped ? "" : ` You guessed $${learner.guess}.`) : toldSentence(plan.steps[0], learner)
    : "";
  const alternative = last ? { text: "Start again", run: again } : step?.guess || step?.slider?.sets === "guess" ? { text: "Just show me", run: show } : null;

  return (
    <div className={styles.lesson} ref={root} data-home={onHome || undefined}>
      <article className={styles.card} ref={card} data-closing={closing || undefined} data-later={at.index > 0 ? "" : undefined} data-asking={step?.guess ? "" : undefined} data-lesson-card="">
        <p className={styles.number}>{onHome ? "Try one now" : `Lesson ${lesson.number} of 15 · ${lesson.title}`}</p>
        <Heading className={styles.question}>{question}</Heading>
        {switcher}
        {step && plan ? (
          <>
            <div className={styles.body} aria-live="polite" data-step={step.id}>
              {step.check ? <p className={styles.kicker}>Check yourself</p> : null}
              {step.line ? <p className={styles.kicker}>You can now say</p> : null}
              {step.say.map((rich, part) => (
                <p key={part}>
                  <RichText rich={rich} sources={plan.sources} fill={fill} />
                  {part === 0 ? told : null}
                </p>
              ))}
              {step.line ? <p className={styles.line}><RichText rich={step.line} sources={plan.sources} fill={fill} /></p> : null}
              {step.check ? <p><RichText rich={step.check.question} sources={plan.sources} fill={fill} /></p> : null}
              {printing ? <p>{toGo(left)}</p> : null}
              {step.note ? <p className={styles.small}>{step.note}</p> : null}
              <WhyRounded kind={step.rounded} />
            </div>
            {step.guess ? (
              <div data-controls="" className={styles.choices} role="group" aria-label="Your guess">
                {step.guess.choices.map((choice, option) => (
                  <button
                    key={choice}
                    type="button"
                    className={styles.choice}
                    aria-pressed={learner.choice === option}
                    onClick={() => {
                      setNudge("");
                      setLearner((now) => ({ ...now, choice: option, skipped: false }));
                    }}
                  >
                    {choice}
                  </button>
                ))}
              </div>
            ) : null}
            {step.slider ? (
              <label data-controls="" className={styles.slider}>
                <output>{step.slider.sets === "guess" ? `$${learner.guess}` : `$${learner.price}`}</output>
                <input
                  type="range"
                  aria-label={step.slider.label}
                  min={step.slider.min}
                  max={step.slider.max}
                  step={step.slider.step}
                  value={step.slider.sets === "guess" ? learner.guess : learner.price}
                  onChange={(event) => {
                    const value = Number(event.currentTarget.value);
                    setLearner((now) => ({ ...now, [step.slider?.sets === "guess" ? "guess" : "price"]: value }));
                  }}
                />
              </label>
            ) : null}
            {step.toggle ? (
              <div data-controls="" className={styles.choices} data-one="">
                <button
                  type="button"
                  className={styles.choice}
                  aria-pressed={learner.counted}
                  onClick={() => setLearner((now) => ({ ...now, counted: !now.counted }))}
                >
                  {step.toggle.label}
                </button>
                {/* Both sides lie in the same place, so the card and the desk keep their height. */}
                <div className={styles.sides} role="status">
                  {(["on", "off"] as const).map((side) => (
                    <div key={side} data-shown={learner.counted === (side === "on") || undefined}>
                      <p className={styles.reply}><RichText rich={step.toggle![side]} sources={plan.sources} fill={fill} /></p>
                      <WhyRounded kind={step.toggle!.rounded?.[side]} />
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
            {step.check ? (
              <div data-controls="" className={styles.choices} data-one="" role="group" aria-label="Answers">
                {step.check.choices.map((choice, option) => (
                  <button
                    key={choice}
                    type="button"
                    className={styles.choice}
                    aria-pressed={picked === option}
                    data-right={picked === option && correct ? "" : undefined}
                    onClick={() => {
                      setNudge("");
                      setAnswer({ key: answerKey, choice: option });
                    }}
                  >
                    {choice}
                  </button>
                ))}
              </div>
            ) : null}
            {step.guess || step.check ? (
              <p className={styles.reply} role="status" data-reply="">{reply}</p>
            ) : null}
            <div data-controls="" data-foot="" className={styles.foot}>
              {last ? (
                <Link ref={onward} className={styles.action} href={next.href}>
                  {next.label} <Icon name="next" />
                </Link>
              ) : (
                <button ref={action} type="button" className={styles.action} aria-disabled={waiting || undefined} onClick={press} data-action="">
                  {step.icon ? <Icon name={step.icon} /> : null}
                  {step.button}
                </button>
              )}
              <div className={styles.under}>
                {index > 0 ? <button type="button" className={styles.quiet} onClick={() => go(index - 1, false)}>Back</button> : null}
                {alternative ? <button type="button" className={styles.quiet} onClick={alternative.run}>{alternative.text}</button> : null}
                <span className={styles.marks} role="img" aria-label={`Step ${index + 1} of ${total}`}>
                  {plan.steps.map((item, dot) => <i key={item.id} data-on={dot <= index || undefined} />)}
                </span>
              </div>
            </div>
          </>
        ) : (
          <div className={styles.body}>{unavailable}</div>
        )}
      </article>
      {step && plan && scene ? (
        <div className={styles.stageSpace} data-stage-space="" role="group" aria-label="The desk">
          <PaperStage
            key={at.round}
            scene={scene}
            play={at.forward && !switched}
            liveKey={`${plan.company.ticker}:${step.id}`}
            sources={plan.sources}
            asking={Boolean(step.guess)}
            report={
              printing && sheet ? (
                <Suspense fallback={null}>
                  <Sheet promise={sheet} printed={finished} fresh={printing} price={learner.price} />
                </Suspense>
              ) : undefined
            }
          />
          <DeskList plan={plan} scene={scene} />
        </div>
      ) : (
        <div className={`${styles.stageSpace} ${paper.stage}`} data-stage-space="" />
      )}
    </div>
  );
}

/** Only where the figures on the card don’t add up as printed. */
function WhyRounded({ kind }: { kind: Step["rounded"] }) {
  return kind ? <p className={styles.small} data-rounding-note="">{kind === "sum" ? roundedSumNote : roundedGapNote}</p> : null;
}

/** What is on the desk now, for people who don't see it. */
function DeskList({ plan, scene }: { plan: LessonPlan; scene: Step["scene"] }) {
  const rows = deskRows(scene);
  return rows.length ? (
    <ul className="sr-only" aria-label={`On the desk now, ${plan.company.name}`}>
      {rows.map((row) => <li key={row}>{row}</li>)}
    </ul>
  ) : null;
}
