"use client";

/* Lesson 15 on the desk: the printed sheet with its five Apple lines, one in
   focus at a time, and the learner's view landing on it as an orange note.
   The draft model, its browser-storage key and the completion rule are the
   existing Capstone ones: two views, a stated basis for any clear view, one
   uncertainty, a price or none on purpose, and a reviewed sheet. */

import Link from "next/link";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { useLearningProgress } from "@/components/learning-progress-provider";
import { CheckupPaper } from "@/components/paper/checkup-paper";
import { Icon } from "@/components/paper/icons";
import styles from "@/components/paper/lesson.module.css";
import { PaperStage } from "@/components/paper/paper-stage";
import { toDeskTop } from "@/components/paper/steady-desk";
import {
  buildCapstoneDraftKey,
  clearCapstoneDraft,
  createEmptyCapstoneDraft,
  readCapstoneDraft,
  validateCapstoneCompletion,
  writeCapstoneDraft,
  type CapstoneDraft,
  type JudgmentStance,
  type LearnerJudgment,
} from "@/lib/capstone-draft";
import type { CheckupSheet, LiveValue } from "@/lib/lesson-scenes/types";
import type { Scene } from "@/lib/paper-scene";
import { calculateEducationalPe } from "@/lib/pe-ratio-learning";

import { checkupViews } from "./checkup-views";
import form from "./checkup.module.css";

const stanceOrder: JudgmentStance[] = ["strong", "weak", "uncertain"];

/** Plain wording for the completion rule's missing items. */
const missingWords: Record<string, string> = {
  "two evidence-linked learner judgments": "Your view on at least two lines",
  "one explicit uncertainty": "One thing this checkup can’t tell you",
  "a resolved valuation choice": "A price on line 5, or “leave the price out”",
  "a positive educational price": "A positive price on line 5",
  "Analysis Note review": "Tick that you’ve read your checkup",
};

const FIRST_VIEW = 1;
const FINISH = 6;
const DONE = 7;

const sheetAt = (step: number): Scene => ({
  unit: "billions",
  max: 100,
  step: 20,
  minor: 10,
  rows: 1,
  noRuler: true,
  items: [
    {
      kind: "report",
      id: "report",
      focusLine: step >= FIRST_VIEW && step < FINISH ? step - FIRST_VIEW : step === 0 ? 0 : undefined,
      whole: step === DONE,
      read: step === FINISH,
      tilt: step === DONE ? -1.4 : 0,
    },
  ],
});

function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export type CheckupQuestion = { id: string; evidenceIds: string[] };

export function CheckupDesk({
  question,
  identity,
  questions,
  sheet,
}: {
  question: string;
  identity: { company: string; accession: string };
  /** The five reviewed questions the draft stores its answers under. */
  questions: CheckupQuestion[];
  sheet: CheckupSheet;
}) {
  const { markExplored } = useLearningProgress();
  const { company, accession } = identity;
  const draftKey = buildCapstoneDraftKey(identity);
  const empty = useCallback(() => createEmptyCapstoneDraft({ company, accession }), [company, accession]);
  const [draft, setDraft] = useState<CapstoneDraft>(empty);
  const [hydrated, setHydrated] = useState(false);
  const [canPersist, setCanPersist] = useState(true);
  const [at, setAt] = useState({ step: 0, forward: true });
  const { step } = at;
  const basisId = useId();
  const card = useRef<HTMLElement>(null);
  const wasLast = useRef(false);

  useEffect(() => {
    const restored = readCapstoneDraft(browserStorage(), draftKey);
    setDraft(restored.draft);
    setCanPersist(restored.persistence === "local-browser");
    setHydrated(true);
  }, [draftKey]);

  useEffect(() => {
    if (!hydrated || !canPersist) return;
    if (!writeCapstoneDraft(browserStorage(), draftKey, draft)) setCanPersist(false);
  }, [canPersist, draft, draftKey, hydrated]);

  const priceInput = draft.valuation.state === "scenario" ? draft.valuation.priceInput : "";
  // The draft holds the price; the ratio is recalculated from it, never stored.
  const pe = useMemo(() => {
    if (!priceInput.trim() || !sheet.eps) return { result: null, error: null };
    try {
      return { result: calculateEducationalPe(priceInput, sheet.eps), error: null };
    } catch (caught) {
      return { result: null, error: caught instanceof Error ? caught.message : "Enter a positive price." };
    }
  }, [sheet.eps, priceInput]);

  const completion = validateCapstoneCompletion(draft);

  const go = useCallback((to: number, forward: boolean) => {
    setAt({ step: Math.max(0, Math.min(DONE, to)), forward });
    card.current?.scrollTo({ top: 0 });
  }, []);

  // The last two steps show the whole sheet, so the page is long on a phone. Coming to one, or back from one, starts at the top of the paper.
  const long = step >= FINISH;
  const wasAt = useRef(0);
  useLayoutEffect(() => {
    if (wasAt.current !== step && (long || wasAt.current >= FINISH)) toDeskTop();
    wasAt.current = step;
  }, [long, step]);

  function update(change: (current: CapstoneDraft) => CapstoneDraft) {
    setDraft((current) => ({ ...change(current), noteReviewed: false }));
  }

  const judged = (index: number) => draft.judgments.find((item) => item.questionId === questions[index].id);

  function setView(index: number, change: Partial<Pick<LearnerJudgment, "stance" | "basis">> | null) {
    const { id, evidenceIds } = questions[index];
    update((current) => {
      const others = current.judgments.filter((item) => item.questionId !== id);
      if (change === null) return { ...current, judgments: others };
      const existing = current.judgments.find((item) => item.questionId === id);
      const stance = change.stance ?? existing?.stance ?? "uncertain";
      const next: LearnerJudgment = {
        id: `judgment-${id}`,
        questionId: id,
        stance,
        interpretation: `Line ${index + 1}: ${checkupViews[index].labels[stance]}`,
        basis: change.basis ?? existing?.basis ?? "",
        evidenceIds,
      };
      return {
        ...current,
        selectedEvidenceIds: [...new Set([...current.selectedEvidenceIds, ...evidenceIds])],
        judgments: [...others, next],
      };
    });
  }

  const setPrice = (value: string) => update((current) => ({ ...current, valuation: { state: "scenario", priceInput: value } }));

  const press = useCallback(() => {
    if (step === DONE) return;
    if (step === FINISH) {
      if (!completion.complete) return;
      markExplored(["capstone"]);
    }
    go(step + 1, true);
  }, [completion.complete, go, markExplored, step]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented) return;
      if (event.target instanceof Element && event.target.closest("input, select, textarea, [popover], [data-menu]")) return;
      if (document.querySelector("[popover]:popover-open, [data-menu]:is([data-open], [open])")) return;
      if (event.key === "ArrowRight") press();
      if (event.key === "ArrowLeft" && step > 0) go(step - 1, false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [go, press, step]);

  // The button becomes a link at the end: keep the keyboard on it.
  const onward = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (step === DONE && !wasLast.current && document.activeElement === document.body) onward.current?.focus({ preventScroll: true });
    wasLast.current = step === DONE;
  }, [step]);

  const scene = useMemo(() => sheetAt(step), [step]);
  const fill = (value: LiveValue) => (value === "price" ? `$${(pe.result?.normalizedPrice ?? "").replace(/\.00$/u, "")}` : (pe.result?.displayRatio ?? "").replace("×", ""));
  const notes = checkupViews.map((view, index) => {
    const mine = judged(index);
    return mine ? `${view.labels[mine.stance]}${mine.stance !== "uncertain" && mine.basis.trim() ? `, next to ${mine.basis.trim()}` : ""}` : null;
  });
  const lineFive: ReactNode = pe.result
    ? null
    : draft.valuation.state === "unassessed"
      ? "Left out on purpose. You chose not to set a price."
      : "Not filled in yet. Add a price you choose, or leave the price out.";

  const index = step - FIRST_VIEW;
  const view = step >= FIRST_VIEW && step < FINISH ? checkupViews[index] : null;
  const mine = view ? judged(index) : undefined;
  const needsBasis = (mine?.stance === "strong" || mine?.stance === "weak") && !mine.basis.trim();
  const button = step === 0 ? "Start with line 1" : step < FINISH - 1 ? `Go to line ${step + 1}` : step === FINISH - 1 ? "Read it once more" : "Tear it off";

  return (
    <div className={styles.lesson} data-long={long || undefined}>
      <article className={styles.card} ref={card} data-lesson-card="" data-asking={view || step === FINISH ? "" : undefined} data-closing={step > 0 || undefined}>
        <p className={styles.number}>Lesson 15 of 15 · Your checkup</p>
        <h1 className={styles.question}>{question}</h1>
        <div className={styles.body} aria-live="polite" data-step={step === 0 ? "start" : view ? `line-${step}` : step === FINISH ? "finish" : "say"}>
          {step === 0 ? <p>Here is the sheet, with one line from each part. These are the facts. Now add what you think of them.</p> : null}
          {view ? (
            <>
              <p className={styles.kicker}>Line {step}, your view</p>
              <p id={basisId}>{view.question}</p>
            </>
          ) : null}
          {step === FINISH ? <p>One last look before you tear it off.</p> : null}
          {step === DONE ? (
            <>
              <p>That is your checkup. The facts are Apple’s, the views are yours, and nobody grades them.</p>
              <p className={styles.small}>Finishing records that you worked through the course, not whether your views are right.</p>
            </>
          ) : null}
        </div>
        {step === FINISH - 1 ? (
          <div className={form.price}>
            <label className={form.typed}>
              <span aria-hidden="true">● $</span>
              <input
                inputMode="decimal"
                placeholder="your price"
                aria-label="A price per share you choose, in US dollars"
                value={priceInput}
                onChange={(event) => setPrice(event.target.value)}
              />
            </label>
            <div className={styles.slider}>
              <input
                type="range"
                aria-label="The price you choose for one share"
                min={50}
                max={300}
                step={10}
                value={Number(priceInput) >= 50 && Number(priceInput) <= 300 ? Number(priceInput) : 200}
                onChange={(event) => setPrice(event.currentTarget.value)}
              />
            </div>
            <label className={form.tick}>
              <input
                type="checkbox"
                checked={draft.valuation.state === "unassessed"}
                onChange={(event) =>
                  update((current) => ({
                    ...current,
                    valuation: event.target.checked ? { state: "unassessed", priceInput: "" } : { state: "unresolved", priceInput: "" },
                  }))
                }
              />
              Leave the price out
            </label>
            {pe.error && priceInput ? <p className={form.hint} role="status">{pe.error}</p> : null}
          </div>
        ) : null}
        {view ? (
          <>
            <div className={styles.choices} role="group" aria-labelledby={basisId}>
              {stanceOrder.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={styles.choice}
                  aria-pressed={mine?.stance === value}
                  onClick={() => setView(index, mine?.stance === value ? null : { stance: value })}
                >
                  {view.labels[value]}
                </button>
              ))}
            </div>
            {mine && mine.stance !== "uncertain" ? (
              <label className={form.field}>
                <span>Compared with what?</span>
                <input placeholder={view.example} value={mine.basis} aria-invalid={needsBasis || undefined} onChange={(event) => setView(index, { basis: event.target.value })} />
              </label>
            ) : null}
            {needsBasis ? <p className={form.hint} role="status">Name another company, another year, or another line here.</p> : null}
          </>
        ) : null}
        {step === FINISH ? (
          <>
            <label className={form.field}>
              <span>One thing this checkup can’t tell you, and why it matters</span>
              <textarea
                rows={2}
                placeholder="e.g. when the borrowings are due, or whether this year was unusual"
                value={draft.uncertainty}
                onChange={(event) => update((current) => ({ ...current, uncertainty: event.target.value }))}
              />
            </label>
            <label className={form.tick}>
              <input type="checkbox" checked={draft.noteReviewed} onChange={(event) => setDraft((current) => ({ ...current, noteReviewed: event.target.checked }))} />
              I’ve read my checkup, including where each number came from.
            </label>
            {completion.complete ? null : (
              <div className={form.missing} role="status">
                <strong>Still to do:</strong>
                <ul>{completion.missing.map((item) => <li key={item}>{missingWords[item] ?? item}</li>)}</ul>
              </div>
            )}
          </>
        ) : null}
        {step >= FINISH ? (
          <p className={styles.small}>
            {canPersist ? "Saved only in this browser, for this filing. It isn’t sent anywhere." : "This browser can’t save it; it lasts until you leave the page."}{" "}
            <button
              type="button"
              className={form.clear}
              onClick={() => {
                const cleared = clearCapstoneDraft(browserStorage(), draftKey);
                setDraft(empty());
                setCanPersist(cleared);
                go(0, false);
              }}
            >
              Clear my checkup
            </button>
          </p>
        ) : null}
        <div data-foot="" className={styles.foot}>
          {step === DONE ? (
            <Link ref={onward} className={styles.action} href="/explore">
              Try another company <Icon name="next" />
            </Link>
          ) : (
            <button type="button" className={styles.action} data-action="" aria-disabled={(step === FINISH && !completion.complete) || undefined} onClick={press}>
              {step === FINISH ? <Icon name="cut" /> : null}
              {button}
            </button>
          )}
          <div className={styles.under}>
            {step > 0 ? <button type="button" className={styles.quiet} onClick={() => go(step - 1, false)}>Back</button> : null}
            {step === DONE ? <button type="button" className={styles.quiet} onClick={() => go(0, false)}>Start again</button> : null}
            <span className={styles.marks} role="img" aria-label={`Step ${step + 1} of ${DONE + 1}`}>
              {Array.from({ length: DONE + 1 }, (_, dot) => <i key={dot} data-on={dot <= step || undefined} />)}
            </span>
          </div>
        </div>
      </article>
      <div className={styles.stageSpace} data-stage-space="" role="group" aria-label="The desk">
        <PaperStage
          scene={scene}
          play={at.forward}
          liveKey={String(step)}
          sources={sheet.sources}
          report={<CheckupPaper sheet={sheet} printed={() => true} dimmed={view ? step : undefined} views={notes} lineFive={lineFive} fill={fill} />}
        />
      </div>
    </div>
  );
}
