"use client";

// Lessons 13 and 14, "Practice more": the learner's own price, to the cent,
// against one reported number. The price is never saved and never a market
// price; trying one does not finish the lesson on its own.
import { useMemo, useState, type ReactNode } from "react";

import { useLearningProgress } from "@/components/learning-progress-provider";
import { Fine, FilingLine, Receipt } from "@/components/paper/below";
import styles from "@/components/paper/practice.module.css";
import { formatDate, formatExactCount, formatShareBillions } from "@/components/v3/format";
import type { CompanyEarningsPerShare, CompanySharesOutstanding } from "@/lib/api";
import type { ConceptId } from "@/lib/lesson-catalog";
import { formatTotal } from "@/lib/lesson-scenes/live";
import { calculateEducationalMarketCap } from "@/lib/market-cap-learning";
import { calculateEducationalPe } from "@/lib/pe-ratio-learning";

const ladderPrices = ["50", "100", "150", "200", "250", "300"];
const shortName = (name: string) => name.replace(/,?\s+(Inc\.|Corporation)$/u, "");

/** The result of a price, or the reason it can't be used. Empty input is neither. */
function attempt<T>(input: string, calculate: (price: string) => T): { result: T | null; error: string | null } {
  if (!input.trim()) return { result: null, error: null };
  try {
    return { result: calculate(input), error: null };
  } catch (caught) {
    return { result: null, error: caught instanceof Error ? caught.message : "Enter a positive price." };
  }
}

function PriceField({ value, onChange, note }: { value: string; onChange: (value: string) => void; note: string }) {
  return (
    <>
      <label className={styles.price}>
        <span>● You choose: $</span>
        <input
          inputMode="decimal"
          placeholder="Type a price"
          aria-label="A price per share you choose, in US dollars"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </label>
      <p className={styles.quiet} role="status">{note}</p>
    </>
  );
}

function Ladder({ caption, head, rows, chosen, onChoose }: { caption: string; head: string[]; rows: Array<[string, string, string]>; chosen: string; onChoose: (price: string) => void }) {
  return (
    <table className={styles.table}>
      <caption>{caption}</caption>
      <thead><tr>{head.map((cell) => <th key={cell} scope="col">{cell}</th>)}</tr></thead>
      <tbody>
        {rows.map(([price, by, result]) => (
          <tr key={price} data-active={Number(chosen) === Number(price) ? "" : undefined}>
            <td><button type="button" className={styles.pick} aria-pressed={Number(chosen) === Number(price)} onClick={() => onChoose(price)}>${price}</button></td>
            <td>{by}</td>
            <td>{result}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function DoneStep({ id, ready, label }: { id: ConceptId; ready: boolean; label: string }) {
  const { markExplored } = useLearningProgress();
  const [done, setDone] = useState(false);
  return (
    <>
      <button
        type="button"
        className={styles.done}
        disabled={!ready || done}
        onClick={() => {
          markExplored([id]);
          setDone(true);
        }}
      >
        {done ? "Lesson explored" : label}
      </button>
      <p className={styles.quiet}>{ready ? "Trying a price doesn’t finish the lesson on its own." : "Choose a price first."}</p>
    </>
  );
}

const yourPrice = (name: string) => `This is a price you choose, not ${name}’s real share price.`;
const shown = (price: string) => `$${price.replace(/\.00$/u, "")}`;

/* ---------------- Lesson 13 · Market cap ---------------- */

export function MarketCapPractice({ response }: { response: CompanySharesOutstanding }) {
  const [price, setPrice] = useState("");
  const { fact, company } = response;
  const name = shortName(company.name);
  const { result, error } = useMemo(() => attempt(price, (value) => calculateEducationalMarketCap(fact.value, value)), [fact.value, price]);
  const chosen = result ? (Number(result.priceCents) / 100).toFixed(2) : null;
  let sentence: ReactNode = "Choose a price to write this sentence.";
  if (result && chosen) {
    sentence = <>At <b>{shown(chosen)}</b> a share, a price I chose, {name}’s shares would add up to <b>{formatTotal(result.marketCapCents)}</b>.</>;
  }
  return (
    <div className={styles.form}>
      <PriceField value={price} onChange={setPrice} note={error ?? yourPrice(name)} />
      <p aria-live="polite">{sentence}</p>
      <Receipt
        title="How we got the total"
        rows={[
          { ev: "reported", label: fact.reportedLabel, value: formatExactCount(fact.value) },
          { ev: result ? "yours" : "none", label: "× The price you chose", value: chosen ? `$${chosen}` : "Not filled in yet" },
          { ev: result ? "calculated" : "none", label: "= Total for all shares", value: result ? result.exactDollars : "Waiting for a price" },
        ]}
      />
      <Ladder
        caption={`Shares on ${formatDate(fact.asOfDate)}, at prices you could choose`}
        head={["If you chose", "× shares", "= total (▲)"]}
        rows={ladderPrices.map((item) => [item, formatShareBillions(fact.value), formatTotal(calculateEducationalMarketCap(fact.value, item).marketCapCents)])}
        chosen={price}
        onChoose={setPrice}
      />
      <p className={styles.quiet}>Double the price and the total doubles. The share count doesn’t move.</p>
      <DoneStep id="market-cap" ready={Boolean(result)} label="I see how price and shares combine" />
    </div>
  );
}

export function SharesReceipt({ response }: { response: CompanySharesOutstanding }) {
  const { fact, company } = response;
  return (
    <Receipt
      title="Shares on one day"
      rows={[{ ev: "reported", label: fact.reportedLabel, note: `${formatShareBillions(fact.value)} shares`, value: formatExactCount(fact.value) }]}
    >
      <FilingLine company={company.name} when={`shares as of ${formatDate(fact.asOfDate)}`} before="cover page of " filing={fact} />
      <Fine>The price in this lesson is one you choose. FinPath shows no market prices.</Fine>
    </Receipt>
  );
}

/* ---------------- Lesson 14 · P/E ---------------- */

export function PePractice({ response }: { response: CompanyEarningsPerShare }) {
  const [price, setPrice] = useState("");
  const { statement, company } = response;
  const name = shortName(company.name);
  const eps = statement.dilutedEps.value;
  const { result, error } = useMemo(() => attempt(price, (value) => calculateEducationalPe(value, eps)), [eps, price]);
  const rows = ladderPrices.flatMap((item): Array<[string, string, string]> => {
    const at = attempt(item, (value) => calculateEducationalPe(value, eps)).result;
    return at ? [[item, `$${eps}`, at.displayRatio]] : [];
  });
  return (
    <div className={styles.form}>
      <PriceField value={price} onChange={setPrice} note={error ?? yourPrice(name)} />
      <p aria-live="polite">
        {result ? (
          <>
            At <b>{shown(result.normalizedPrice)}</b> a share, a price I chose, that would be <b>{result.displayRatio.replace("×", "")}</b> times {name}’s FY
            {statement.fiscalYear} diluted EPS.
          </>
        ) : (
          "Choose a price to write this sentence."
        )}
      </p>
      <Ladder
        caption={`${name}’s FY${statement.fiscalYear} diluted EPS, at prices you could choose`}
        head={["If you chose", "÷ EPS", "= P/E (▲)"]}
        rows={rows}
        chosen={price}
        onChoose={setPrice}
      />
      <p className={styles.quiet}>Double the price and the P/E doubles. The earnings per share don’t move.</p>
      <DoneStep id="pe-ratio" ready={Boolean(result)} label="I see what the multiple compares" />
    </div>
  );
}
