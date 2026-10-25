"use client";

// Lessons 13 and 14: the learner's own price (●) meets one reported number (■)
// and FinPath calculates the result (▲). The price is never saved and never a
// market price; calculating alone does not complete the lesson.
import { useMemo, useState, type ReactNode } from "react";

import { useLearningProgress } from "@/components/learning-progress-provider";
import type { CompanyEarningsPerShare, CompanySharesOutstanding } from "@/lib/api";
import { calculateEducationalMarketCap, type EducationalMarketCap } from "@/lib/market-cap-learning";

import { PeLine } from "./checkup-lines";
import { formatDate, formatExactCount, formatExactUsd, formatShareBillions } from "./format";
import { peLadder, useEducationalPe } from "./shared";
import { InlineNum, Notes, Num, Receipt, ReceiptRow, SayLine, Section, SourceLink, WorkItThrough } from "./ui";
import styles from "./v3.module.css";

const quickPrices = ["100", "150", "200", "250", "300"];
const ladderPrices = ["50", "100", "150", "200", "250", "300"];

/** Display scale for a calculated total; the exact amount sits in the receipt. */
function formatScale(cents: bigint): string {
  const dollars = Number(cents) / 100;
  return dollars >= 1e12 ? `$${(dollars / 1e12).toFixed(1)}T` : `$${(dollars / 1e9).toFixed(1)}B`;
}

function priceText(normalized: string): string {
  return `$${normalized.replace(/\.00$/u, "")}`;
}

function PriceInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <label className={styles.priceField}>
      <span className={`${styles.num} ${styles.numYours}`}>
        <span className={styles.numSource}>
          <span aria-hidden="true">●</span> You choose
        </span>
      </span>
      <span className={styles.priceInputRow}>
        <span aria-hidden="true">$</span>
        <input
          inputMode="decimal"
          placeholder="Type a price"
          aria-label="A price per share you choose, in US dollars"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </span>
    </label>
  );
}

function QuickPrices({ chosen, onChoose }: { chosen: string | null; onChoose: (value: string) => void }) {
  return (
    <div className={styles.quick} role="group" aria-label="Try a price">
      <span className={styles.quickLabel}>Try a price:</span>
      {quickPrices.map((price) => (
        <button key={price} type="button" aria-pressed={chosen === `${price}.00`} onClick={() => onChoose(price)}>
          ${price}
        </button>
      ))}
    </div>
  );
}

function DoneStep({ ready, done, onDone, label }: { ready: boolean; done: boolean; onDone: () => void; label: string }) {
  return (
    <div className={styles.doneStep}>
      <button type="button" disabled={!ready || done} onClick={onDone}>
        {done ? "Lesson explored" : label}
      </button>
      <p className={styles.fine}>{ready ? "Trying a price doesn’t finish the lesson on its own." : "Choose a price first."}</p>
    </div>
  );
}

/* ---------------- Lesson 13 · Market cap ---------------- */

export function MarketCapLab({
  response,
  more,
}: {
  response: CompanySharesOutstanding;
  more: ReactNode;
}) {
  const { markExplored } = useLearningProgress();
  const [priceInput, setPriceInput] = useState("");
  const [done, setDone] = useState(false);
  const { fact, company } = response;
  const name = company.name.replace(/,?\s+(Inc\.|Corporation)$/u, "");

  const { result, error } = useMemo((): { result: EducationalMarketCap | null; error: string | null } => {
    if (!priceInput.trim()) return { result: null, error: null };
    try {
      return { result: calculateEducationalMarketCap(fact.value, priceInput), error: null };
    } catch (caught) {
      return { result: null, error: caught instanceof Error ? caught.message : "Enter a positive price." };
    }
  }, [fact.value, priceInput]);
  const chosen = result ? (Number(result.priceCents) / 100).toFixed(2) : null;
  const ladder = ladderPrices.map((price) => ({ price, total: calculateEducationalMarketCap(fact.value, price) }));
  const choose = (value: string) => {
    setPriceInput(value);
    setDone(false);
  };

  return (
    <>
      <div className={styles.equationBar}>
        <div className={styles.equation} aria-live="polite">
          <PriceInput value={priceInput} onChange={choose} />
          <span className={styles.op} aria-hidden="true">×</span>
          <Num kind="reported" size="lg" source={`${name} · shares on ${formatDate(fact.asOfDate)}`} value={formatShareBillions(fact.value)} />
          <span className={styles.op} aria-hidden="true">=</span>
          <Num
            kind={result ? "calculated" : "unknown"}
            size="lg"
            source={result ? "FinPath calculated" : "Waiting for a price"}
            value={result ? formatScale(result.marketCapCents) : "?"}
          />
        </div>
      </div>
      <div className={styles.hero} style={{ paddingTop: "1.25rem" }}>
        <QuickPrices chosen={chosen} onChoose={choose} />
        <p className={styles.fine} style={{ marginTop: "0.75rem", fontSize: "0.95rem" }}>
          {error ?? `This is a price you choose, not ${name}’s real share price.`}
        </p>
      </div>

      <Section label="How we got this number" title="Shares on one day, times your price." tone="white">
        <Receipt>
          <ReceiptRow label={fact.reportedLabel}>
            <Num kind="reported" size="sm" source={`${name} reported`} value={formatExactCount(fact.value)} />
          </ReceiptRow>
          <ReceiptRow label="× The price you chose">
            <Num kind={result ? "yours" : "unknown"} size="sm" source={result ? "You chose" : "Not filled in yet"} value={chosen ? `$${chosen}` : "—"} />
          </ReceiptRow>
          <ReceiptRow label="= Total for all shares">
            <Num kind={result ? "calculated" : "unknown"} size="sm" source={result ? "FinPath calculated" : "Waiting for a price"} value={result ? result.exactDollars : "—"} />
          </ReceiptRow>
          <p className={styles.fine}>
            {company.name} · shares as of {formatDate(fact.asOfDate)} · cover page of Form {fact.form} filed {formatDate(fact.filedAt)} ·
            accession {fact.accession} · <SourceLink href={fact.sourceUrl}>SEC filing</SourceLink>
          </p>
        </Receipt>
      </Section>

      <WorkItThrough title="Change the price, keep the shares">
        <table className={styles.peTable}>
          <caption className={styles.srOnly}>
            Market cap at different prices you could choose, with {name}’s shares outstanding on {formatDate(fact.asOfDate)}
          </caption>
          <thead>
            <tr>
              <th scope="col">If you chose</th>
              <th scope="col">× shares</th>
              <th scope="col">= total (FinPath calculated)</th>
            </tr>
          </thead>
          <tbody>
            {ladder.map((row) => (
              <tr key={row.price} data-active={chosen === `${row.price}.00` ? "" : undefined}>
                <td>
                  <button type="button" onClick={() => choose(row.price)}>${row.price}</button>
                </td>
                <td>{formatShareBillions(fact.value)}</td>
                <td>{formatScale(row.total.marketCapCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className={styles.fine}>Double the price and the total doubles. The share count doesn’t move.</p>
        <DoneStep
          ready={Boolean(result)}
          done={done}
          label="I see how price and shares combine"
          onDone={() => {
            markExplored(["market-cap"]);
            setDone(true);
          }}
        />
      </WorkItThrough>

      <Section label="What you can say now" title="Your line for Part 5, continued." tone="bone">
        <SayLine
          conceptId="market-cap"
          company={company}
          sentence={
            result && chosen ? (
              <>
                At <InlineNum kind="yours">{priceText(chosen)}</InlineNum> a share — a price I chose — {name}’s shares would add up to{" "}
                <InlineNum kind="calculated">{formatScale(result.marketCapCents)}</InlineNum>.
              </>
            ) : (
              <span className={styles.notFilled}>Not filled in yet. Choose a price above to write this line.</span>
            )
          }
          lookAt={[
            "The date of the share count next to the date of any price you compare it with.",
            "Whether the share count is rising or falling over several years.",
            "What the company earns for that total. That’s the next lesson.",
          ]}
        />
      </Section>

      <Section label="Keep in mind" title="Three things." tone="white">
        <Notes
          notes={[
            "The price is yours. FinPath doesn’t show real share prices.",
            "Shares outstanding is a count on one day, not the average used for EPS.",
            "A bigger total isn’t automatically better, and a smaller one isn’t automatically worse.",
          ]}
          more={more}
        />
      </Section>
    </>
  );
}

/* ---------------- Lesson 14 · P/E ---------------- */

export function PeLab({ response, more }: { response: CompanyEarningsPerShare; more: ReactNode }) {
  const { markExplored } = useLearningProgress();
  const [done, setDone] = useState(false);
  const { statement, company } = response;
  const name = company.name.replace(/,?\s+(Inc\.|Corporation)$/u, "");
  const eps = statement.dilutedEps.value;
  const scenario = useEducationalPe(eps);
  const chosen = scenario.result?.normalizedPrice ?? null;
  const verification = statement.dilutedVerification;
  const choose = (value: string) => {
    scenario.setPriceInput(value);
    setDone(false);
  };
  const ladder = peLadder(ladderPrices, eps);

  return (
    <>
      <div className={styles.equationBar}>
        <div className={styles.equation} aria-live="polite">
          <PriceInput value={scenario.priceInput} onChange={choose} />
          <span className={styles.op} aria-hidden="true">÷</span>
          <Num kind="reported" size="lg" source={`${name} · FY${statement.fiscalYear} diluted EPS`} value={`$${eps}`} />
          <span className={styles.op} aria-hidden="true">=</span>
          <Num
            kind={scenario.result ? "calculated" : "unknown"}
            size="lg"
            source={scenario.result ? "FinPath calculated" : "Waiting for a price"}
            value={scenario.result ? scenario.result.displayRatio : "?"}
          />
        </div>
      </div>
      <div className={styles.hero} style={{ paddingTop: "1.25rem" }}>
        <QuickPrices chosen={chosen} onChoose={choose} />
        <p className={styles.fine} style={{ marginTop: "0.75rem", fontSize: "0.95rem" }}>
          {scenario.error ?? `This is a price you choose, not ${name}’s real share price.`}
        </p>
      </div>

      <Section label="How we got this number" title="One year of earnings for each share." tone="white">
        <Receipt summary={`How we got $${eps}`}>
          <ReceiptRow label={statement.earningsNumerator.reportedLabel}>
            <Num kind="reported" size="sm" source={`${name} reported`} value={formatExactUsd(statement.earningsNumerator.value)} />
          </ReceiptRow>
          <ReceiptRow label={`÷ ${statement.dilutedWeightedAverageShares.reportedLabel}`}>
            <Num kind="reported" size="sm" source={`${name} reported`} value={formatExactCount(statement.dilutedWeightedAverageShares.value)} />
          </ReceiptRow>
          <ReceiptRow label="= FinPath check, rounded to two places">
            <Num kind="calculated" size="sm" source="FinPath calculated" value={`$${verification.roundedResult}`}>
              {verification.matchesReported ? "Matches the EPS the company reported" : "Does not match the reported EPS"}
            </Num>
          </ReceiptRow>
          <p className={styles.fine}>
            {company.name} · FY{statement.fiscalYear} ended {formatDate(statement.endDate)} · Form {statement.form} filed{" "}
            {formatDate(statement.filedAt)} · accession {statement.accession} · <SourceLink href={statement.sourceUrl}>SEC filing</SourceLink>
          </p>
        </Receipt>
      </Section>

      <WorkItThrough title="The price changes. The earnings per share doesn’t.">
        <table className={styles.peTable}>
          <caption className={styles.srOnly}>
            P/E at different prices you could choose, with {name}’s FY{statement.fiscalYear} diluted EPS
          </caption>
          <thead>
            <tr>
              <th scope="col">If you chose</th>
              <th scope="col">÷ EPS</th>
              <th scope="col">= P/E (FinPath calculated)</th>
            </tr>
          </thead>
          <tbody>
            {ladder.map((row) => (
              <tr key={row.price} data-active={chosen === `${row.price}.00` ? "" : undefined}>
                <td>
                  <button type="button" onClick={() => choose(row.price)}>${row.price}</button>
                </td>
                <td>${eps}</td>
                <td>{row.ratio}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className={styles.fine}>Double the price and the P/E doubles. The earnings per share don’t move.</p>
        <DoneStep
          ready={Boolean(scenario.result)}
          done={done}
          label="I see what the multiple compares"
          onDone={() => {
            markExplored(["pe-ratio"]);
            setDone(true);
          }}
        />
      </WorkItThrough>

      <Section label="What you can say now" title="Your line for Part 5, complete." tone="bone">
        <SayLine
          conceptId="pe-ratio"
          company={company}
          sentence={
            scenario.result ? (
              <PeLine name={name} fiscalYear={statement.fiscalYear} price={scenario.result.normalizedPrice} ratio={scenario.result.displayRatio} />
            ) : (
              <span className={styles.notFilled}>Not filled in yet. Choose a price above to write this line.</span>
            )
          }
          lookAt={[
            "The same company at other prices, using the same kind of EPS.",
            "Whether this year’s earnings were unusual. A one-off year changes the multiple.",
            "Other companies’ P/E only when their earnings are measured the same way.",
          ]}
        />
      </Section>

      <Section label="Keep in mind" title="Three things." tone="white">
        <Notes
          notes={[
            "The price is yours. FinPath doesn’t show real share prices.",
            "P/E is not the number of years it takes to earn your money back.",
            "A higher P/E isn’t automatically expensive, and a lower one isn’t automatically cheap.",
          ]}
          more={more}
        />
      </Section>
    </>
  );
}
