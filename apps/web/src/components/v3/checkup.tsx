"use client";

// Lesson 15: the five-line checkup. Each line repeats the completed line from
// its Part word for word (checkup-lines). The learner's views use the existing
// Capstone draft model and completion rule: the same browser storage key, the
// same "strong / weak / uncertain" stances (shown with wording that fits each
// question), a stated basis for any clear view, one stated uncertainty, a
// resolved price choice and a reviewed note.
import { useEffect, useMemo, useState, type ReactNode } from "react";

import { EvidenceDetails } from "@/components/capstone-evidence-details";
import { useLearningProgress } from "@/components/learning-progress-provider";
import type { CapstoneData } from "@/lib/capstone-data";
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
import { lessonParts } from "@/lib/lesson-catalog";
import { calculateEducationalPe } from "@/lib/pe-ratio-learning";
import type { ReconciledIncome } from "@/lib/v3-data";
import type { PositionEntry } from "@/lib/v3-data-b";

import { howItGetsPaidShort } from "./business-sentences";
import { BusinessLine, MarginLine, OperatingClause, PeLine, PositionLine } from "./checkup-lines";
import { formatDate } from "./format";
import styles from "./v3.module.css";

type AvailablePosition = Extract<PositionEntry, { state: "available" }>;

/** Per-line wording for the three stances; the stored value is the Capstone stance. */
const views: Array<{ question: string; labels: Record<JudgmentStance, string>; example: string }> = [
  {
    question: "How spread out are Apple’s ways of getting paid?",
    labels: { strong: "Spread out", weak: "Concentrated", uncertain: "Not sure" },
    example: "e.g. Microsoft or Walmart",
  },
  {
    question: "For a business like this, is that a lot to keep?",
    labels: { strong: "High", weak: "Low", uncertain: "Not sure" },
    example: "e.g. Microsoft’s FY2026",
  },
  {
    question: "How closely does Apple’s profit turn into cash?",
    labels: { strong: "Closely", weak: "Loosely", uncertain: "Not sure" },
    example: "e.g. its net income that year",
  },
  {
    question: "How comfortable is the cash and securities against the borrowings?",
    labels: { strong: "Comfortable", weak: "Tight", uncertain: "Not sure" },
    example: "e.g. when the borrowings are due",
  },
  {
    question: "Do the earnings support the price you chose, or is it stretched?",
    labels: { strong: "Supported", weak: "Stretched", uncertain: "Not sure" },
    example: "e.g. another year’s EPS",
  },
];

const stanceOrder: JudgmentStance[] = ["strong", "weak", "uncertain"];

/** Plain wording for the Capstone completion rule's missing items. */
const missingWords: Record<string, string> = {
  "two evidence-linked learner judgments": "Your view on at least two lines",
  "one explicit uncertainty": "One thing this checkup can’t tell you",
  "a resolved valuation choice": "A price on line 5, or “leave the price out”",
  "a positive educational price": "A positive price on line 5",
  "Analysis Note review": "Tick that you’ve read your checkup",
};

function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function Checkup({
  capstone,
  position,
  income,
  priorIncome,
}: {
  capstone: CapstoneData;
  position: AvailablePosition;
  income: ReconciledIncome;
  priorIncome: ReconciledIncome | null;
}) {
  const { markExplored } = useLearningProgress();
  const identity = { company: capstone.company.slug, accession: capstone.filing.accession };
  const draftKey = buildCapstoneDraftKey(identity);
  const [draft, setDraft] = useState<CapstoneDraft>(() => createEmptyCapstoneDraft(identity));
  const [hydrated, setHydrated] = useState(false);
  const [canPersist, setCanPersist] = useState(true);
  const [finished, setFinished] = useState(false);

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
  const eps = capstone.perShare.dilutedEps.value;
  // The draft holds the price; the ratio is recalculated from it, never stored.
  const pe = useMemo(() => {
    if (!priceInput.trim()) return { result: null, error: null };
    try {
      return { result: calculateEducationalPe(priceInput, eps), error: null };
    } catch (caught) {
      return { result: null, error: caught instanceof Error ? caught.message : "Enter a positive price." };
    }
  }, [eps, priceInput]);

  const completion = validateCapstoneCompletion(draft);
  const name = capstone.company.name.replace(/,?\s+Inc\.$/u, "");

  function update(change: (current: CapstoneDraft) => CapstoneDraft) {
    setDraft((current) => ({ ...change(current), noteReviewed: false }));
    setFinished(false);
  }

  function setView(index: number, change: Partial<Pick<LearnerJudgment, "stance" | "basis">> | null) {
    const question = capstone.casebook[index];
    const evidenceIds = question.evidence.map((item) => item.id);
    update((current) => {
      const others = current.judgments.filter((item) => item.questionId !== question.id);
      if (change === null) return { ...current, judgments: others };
      const existing = current.judgments.find((item) => item.questionId === question.id);
      const stance = change.stance ?? existing?.stance ?? "uncertain";
      const next: LearnerJudgment = {
        id: `judgment-${question.id}`,
        questionId: question.id,
        stance,
        interpretation: `Line ${index + 1}: ${views[index].labels[stance]}`,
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

  const lines: Array<{ sentence: ReactNode; extra?: ReactNode }> = [
    {
      sentence: (
        <BusinessLine
          opener={howItGetsPaidShort(capstone.business.profile)}
          revenue={capstone.performance.revenue.reportedFact.value}
          fiscalYear={capstone.filing.fiscalYear}
          growthPercent={capstone.performance.revenueGrowth?.calculation.displayedResult ?? null}
        />
      ),
    },
    { sentence: <MarginLine income={income} prior={priorIncome} /> },
    { sentence: <OperatingClause data={capstone} /> },
    { sentence: <PositionLine entry={position} /> },
    {
      sentence: pe.result ? (
        <PeLine name={name} fiscalYear={capstone.filing.fiscalYear} price={pe.result.normalizedPrice} ratio={pe.result.displayRatio} />
      ) : draft.valuation.state === "unassessed" ? (
        <span className={styles.notFilled}>Left out on purpose. You chose not to set a price.</span>
      ) : (
        <span className={styles.notFilled}>Not filled in yet. Add a price you choose, or leave the price out.</span>
      ),
      extra: (
        <div className={styles.priceChoice}>
          <label className={styles.smallPrice}>
            <span className={styles.srOnly}>A price per share you choose, in US dollars</span>
            <span aria-hidden="true">● $</span>
            <input
              inputMode="decimal"
              placeholder="your price"
              value={priceInput}
              onChange={(event) => update((current) => ({ ...current, valuation: { state: "scenario", priceInput: event.target.value } }))}
            />
          </label>
          <label className={styles.leaveOut}>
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
          {pe.error && priceInput ? <p className={styles.basisHint} role="status">{pe.error}</p> : null}
        </div>
      ),
    },
  ];

  return (
    <>
      <article className={styles.doc} aria-label={`Your ${name} checkup`}>
        <header className={styles.docHead}>
          <h2>
            {capstone.company.name} · FY{capstone.filing.fiscalYear} checkup
          </h2>
          <p>
            From {name}’s Form {capstone.filing.form} filed {formatDate(capstone.filing.filedAt)} · written with FinPath
          </p>
        </header>
        {lines.map((line, index) => {
          const part = lessonParts[index];
          const judgment = draft.judgments.find((item) => item.questionId === capstone.casebook[index].id);
          return (
            <CheckupRow
              key={part.number}
              number={part.number}
              question={part.question}
              sentence={line.sentence}
              extra={line.extra}
              view={views[index]}
              judgment={judgment}
              onStance={(stance) => setView(index, judgment?.stance === stance ? null : { stance })}
              onBasis={(basis) => setView(index, { basis })}
            />
          );
        })}
        <footer className={styles.docFoot}>
          <span>■ {name} reported · ▲ FinPath calculated · ● you chose</span>
          <span>No buy or sell advice. Your views are your own.</span>
        </footer>
      </article>

      <section className={styles.finish} aria-label="Finish your checkup">
        <label className={styles.finishField}>
          <span>One thing this checkup can’t tell you, and why it matters</span>
          <textarea
            rows={3}
            placeholder="e.g. when the borrowings are due, or whether this year was unusual"
            value={draft.uncertainty}
            onChange={(event) => update((current) => ({ ...current, uncertainty: event.target.value }))}
          />
        </label>
        <label className={styles.leaveOut}>
          <input
            type="checkbox"
            checked={draft.noteReviewed}
            onChange={(event) => setDraft((current) => ({ ...current, noteReviewed: event.target.checked }))}
          />
          I’ve read my checkup, including where each number came from.
        </label>
        {!completion.complete ? (
          <div className={styles.missing} role="status">
            <strong>Still to do:</strong>
            <ul>
              {completion.missing.map((item) => (
                <li key={item}>{missingWords[item] ?? item}</li>
              ))}
            </ul>
          </div>
        ) : null}
        <div className={styles.doneStep}>
          <button
            type="button"
            disabled={!completion.complete || finished}
            onClick={() => {
              markExplored(["capstone"]);
              setFinished(true);
            }}
          >
            {finished ? "Checkup finished" : "Finish my checkup"}
          </button>
          <p className={styles.fine}>
            {canPersist
              ? "Saved only in this browser, for this filing. It isn’t sent anywhere."
              : "This browser can’t save it; it lasts until you leave the page."}{" "}
            <button
              type="button"
              className={styles.linkButton}
              onClick={() => {
                const cleared = clearCapstoneDraft(browserStorage(), draftKey);
                setDraft(createEmptyCapstoneDraft(identity));
                setCanPersist(cleared);
                setFinished(false);
              }}
            >
              Clear my checkup
            </button>
          </p>
        </div>
        {finished ? (
          <p className={styles.fine} role="status">
            Finishing records that you worked through the course, not whether your views are right.
          </p>
        ) : null}
      </section>
    </>
  );
}

function CheckupRow({
  number,
  question,
  sentence,
  extra,
  view,
  judgment,
  onStance,
  onBasis,
}: {
  number: number;
  question: string;
  sentence: ReactNode;
  extra?: ReactNode;
  view: (typeof views)[number];
  judgment: LearnerJudgment | undefined;
  onStance: (stance: JudgmentStance) => void;
  onBasis: (basis: string) => void;
}) {
  const stance = judgment?.stance ?? null;
  // The Capstone rule: a clear view needs a stated basis; "not sure" doesn't.
  const needsBasis = (stance === "strong" || stance === "weak") && (judgment?.basis ?? "").trim() === "";
  const basisId = `checkup-basis-${number}`;
  return (
    <section className={styles.docRow} aria-label={`Line ${number}: ${question}`}>
      <span className={styles.checkupNo} aria-hidden="true">
        {number}
      </span>
      <div className={styles.docRowBody}>
        <p className={styles.docQ}>{question}</p>
        <p className={styles.docSentence}>{sentence}</p>
        {extra}
        <div className={styles.judgeBox}>
          <p className={styles.judgeQ}>Your view: {view.question}</p>
          <div className={styles.judge}>
            <span className={styles.stance} role="group" aria-label={view.question}>
              {stanceOrder.map((value) => (
                <button key={value} type="button" aria-pressed={stance === value} onClick={() => onStance(value)}>
                  {view.labels[value]}
                </button>
              ))}
            </span>
            {stance === "strong" || stance === "weak" ? (
              <label className={styles.basis} htmlFor={basisId}>
                <span>Compared with what?</span>
                <input
                  id={basisId}
                  className={styles.reason}
                  placeholder={view.example}
                  value={judgment?.basis ?? ""}
                  aria-invalid={needsBasis || undefined}
                  onChange={(event) => onBasis(event.target.value)}
                />
              </label>
            ) : null}
          </div>
          {needsBasis ? (
            <p className={styles.basisHint} role="status">
              Say what you compared it with — another company, another year, or another line here.
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/** More detail: every record behind the lines, with what it can't establish. */
export function CheckupEvidence({ capstone }: { capstone: CapstoneData }) {
  return (
    <div className={styles.checkupEvidence}>
      {capstone.casebook.map((question) => (
        <section key={question.id} aria-label={`Evidence for line ${question.number}`}>
          <h3>
            Line {question.number} · {lessonParts[question.number - 1]?.question ?? question.question}
          </h3>
          <ul>
            {question.evidence.map((record) => (
              <li key={record.id}>
                <span>
                  <strong>{record.label}</strong> · {record.displayValue}{" "}
                  <small>
                    {record.provenance === "finpath-derived" ? "▲ FinPath calculated" : record.provenance === "reported" ? "■ reported" : "from the filing’s description"}
                  </small>
                </span>
                <details>
                  <summary>Inspect this record</summary>
                  <EvidenceDetails data={capstone} record={record} />
                </details>
              </li>
            ))}
          </ul>
          <p className={styles.fine}>
            <strong>These records don’t establish:</strong> {question.unknowns.map((item) => item.label).join("; ")}.
          </p>
        </section>
      ))}
      <section aria-label="How the statements connect">
        <h3>How the statements connect</h3>
        <ul>
          {capstone.connections.map((connection) => (
            <li key={connection.id}>
              <strong>{connection.label}</strong> — {connection.boundary}
            </li>
          ))}
        </ul>
      </section>
      <p className={styles.fine}>
        {capstone.company.name} · FY{capstone.filing.fiscalYear} · Form {capstone.filing.form} · accession {capstone.filing.accession} ·{" "}
        {capstone.dataStatuses.map((item) => `${item.source}: ${item.state}`).join(" · ")} ·{" "}
        <a href={capstone.filing.sourceUrl} target="_blank" rel="noreferrer">
          SEC filing ↗
        </a>
      </p>
    </div>
  );
}

