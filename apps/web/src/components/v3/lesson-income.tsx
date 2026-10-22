import { ProfitLearningJourney } from "@/components/profit-learning-journey";
import { ProfitMarginLearning } from "@/components/profit-margin-learning";
import { formatBillions, formatDate, formatExactUsd } from "@/components/v3/format";
import profitContent from "@/content/profit-lessons/aapl-profit-fy2025.json";
import type { IncomeStatementLineId } from "@/lib/api";
import { getLesson } from "@/lib/lesson-catalog";
import { PROFIT_LINE_ORDER } from "@/lib/profit-learning";
import { buildMarginPresentation } from "@/lib/profit-margin";
import type { IncomeLessonData, IncomeResult, ReconciledIncome } from "@/lib/v3-data";

import { LessonPager } from "./pager";
import {
  Hero,
  InlineNum,
  LessonTop,
  Notes,
  NumberKey,
  Num,
  Receipt,
  ReceiptRow,
  SayLine,
  Section,
  SourceLink,
  Unavailable,
  V3Page,
  WorkItThrough,
} from "./ui";
import styles from "./v3.module.css";

const available = (result: IncomeResult | null): ReconciledIncome | null =>
  result?.state === "available" ? result : null;

const period = (income: ReconciledIncome) =>
  `FY${income.statement.statement.fiscalYear} · ${formatDate(income.statement.statement.startDate)} – ${formatDate(income.statement.statement.endDate)}`;

const perHundred = (income: ReconciledIncome) => `$${income.derivation.displayPercent.toFixed(1)}`;

// Plain labels for the comparison table. The reviewed FY2025 filing labels are
// used only in the FY2025 receipt, because they were reviewed for that filing.
const plainLabels: Partial<Record<IncomeStatementLineId, string>> = {
  "total-net-sales": "Revenue",
  "income-tax-provision": "Income taxes",
  "net-income": "Net income",
};

const reviewedLabels = profitContent.lines as Record<IncomeStatementLineId, { reportedLabel: string }>;

function SourceNote({ income }: { income: ReconciledIncome }) {
  const s = income.statement.statement;
  return (
    <p className={styles.fine}>
      {income.company.name} · {period(income)} · Form {s.form} filed {formatDate(s.filedAt)} · accession {s.accession} ·{" "}
      <SourceLink href={s.sourceUrl}>SEC filing</SourceLink>
    </p>
  );
}

/** Apple this year vs last year, line by line, with the change calculated. */
function PriorYearTable({ current, prior, lineIds }: { current: ReconciledIncome; prior: ReconciledIncome; lineIds: IncomeStatementLineId[] }) {
  const fy = current.statement.statement.fiscalYear;
  const py = prior.statement.statement.fiscalYear;
  return (
    <div className={styles.tableScroll}>
      <table className={styles.dataTable}>
        <caption className={styles.srOnly}>{current.company.name} FY{fy} compared with FY{py}</caption>
        <thead>
          <tr>
            <th scope="col">Line</th>
            <th scope="col" className={styles.n}>■ FY{fy}</th>
            <th scope="col" className={styles.n}>■ FY{py}</th>
            <th scope="col" className={styles.n}>▲ Change</th>
          </tr>
        </thead>
        <tbody>
          {lineIds.map((id) => (
            <tr key={id}>
              <th scope="row">{plainLabels[id] ?? id}</th>
              <td className={styles.n}>{formatBillions(current.lines[id])}</td>
              <td className={styles.n}>{formatBillions(prior.lines[id])}</td>
              <td className={`${styles.n} ${styles.calcCell}`}>
                {current.lines[id] - prior.lines[id] >= 0 ? "+" : ""}
                {formatBillions(current.lines[id] - prior.lines[id])}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function OtherCompanies({ others, render }: { others: IncomeResult[]; render: (income: ReconciledIncome) => React.ReactNode }) {
  return (
    <div className={styles.compareRows}>
      {others.map((result) => (
        <div key={result.company.ticker} className={styles.compareRow}>
          <span className={styles.compareName}>
            <strong>{result.company.name}</strong>
            <small>{result.state === "available" ? period(result) : "—"}</small>
          </span>
          {result.state === "available" ? (
            render(result)
          ) : (
            <Num kind="unknown" size="sm" source="Not available yet" value="No reviewed income statement yet" />
          )}
        </div>
      ))}
    </div>
  );
}

/* ---------------- Lesson 4 · Profit ---------------- */

export function V3ProfitLesson({ data }: { data: IncomeLessonData }) {
  const lesson = getLesson("profit");
  const apple = available(data.apple);
  const prior = available(data.applePriorYear);

  return (
    <V3Page>
      <LessonTop lesson={lesson} />
      <Hero>
        {apple ? (
          <div className={styles.heroStack}>
            <Num kind="reported" size="xl" source={`Apple reported · FY${apple.statement.statement.fiscalYear} net income`} value={formatBillions(apple.lines["net-income"])}>
              left after every cost, expense and tax, out of {formatBillions(apple.lines["total-net-sales"])} in Revenue
            </Num>
          </div>
        ) : (
          <Unavailable>{data.apple?.state === "unavailable" ? data.apple.message : data.error} FinPath won’t show a guessed number.</Unavailable>
        )}
      </Hero>

      {apple ? (
        <Section label="How we got this number" title="From Revenue down to Net income." tone="white">
          <Receipt>
            {PROFIT_LINE_ORDER.map((id) => (
              <ReceiptRow key={id} label={reviewedLabels[id]?.reportedLabel ?? id}>
                <Num kind="reported" size="sm" source="Apple reported" value={formatExactUsd(apple.lines[id])} />
              </ReceiptRow>
            ))}
            <SourceNote income={apple} />
          </Receipt>
        </Section>
      ) : null}

      <Section label="Compare" title="Apple against its own previous year." tone="navy">
        {apple && prior ? (
          <>
            <PriorYearTable current={apple} prior={prior} lineIds={["total-net-sales", "income-tax-provision", "net-income"]} />
            <p className={styles.fine}>
              Income taxes are shown next to net income because a single year’s taxes can include one-off
              items, so a change in net income isn’t automatically a change in the business.
            </p>
          </>
        ) : (
          <Unavailable>Apple’s previous year isn’t available yet, so there is no year-on-year comparison here.</Unavailable>
        )}
        <h3 className={styles.subTitle}>Other companies</h3>
        <OtherCompanies
          others={data.others}
          render={(income) => (
            <Num kind="reported" size="md" source="Company reported" value={formatBillions(income.lines["net-income"])}>
              net income
            </Num>
          )}
        />
      </Section>

      {apple ? (
        <WorkItThrough title="Follow every dollar from Revenue to Net income">
          <ProfitLearningJourney incomeStatement={apple.statement} part="practice" />
        </WorkItThrough>
      ) : null}

      <Section label="What you can say now" title="Your line for Part 2, started." tone="bone">
        {apple ? (
          <SayLine
            conceptId="profit"
            sentence={
              <>
                In FY{apple.statement.statement.fiscalYear}, Apple kept{" "}
                <InlineNum kind="reported">{formatBillions(apple.lines["net-income"])}</InlineNum> after all costs and taxes.
              </>
            }
            lookAt={[
              "Taxes and one-off items. They can move net income in a single year.",
              "Net income next to Revenue, not on its own. That’s the next lesson.",
              "More than one year before deciding on a direction.",
            ]}
          />
        ) : (
          <Unavailable>This line stays empty until Apple’s income statement loads.</Unavailable>
        )}
      </Section>

      <Section label="Keep in mind" title="Three things." tone="white">
        <Notes
          notes={[
            "Net income is what’s left after every cost, expense and tax.",
            "Profit on paper isn’t the same as cash in the bank. That’s Part 3.",
            "One year’s profit can include items that won’t happen again.",
          ]}
          more={apple ? <ProfitLearningJourney incomeStatement={apple.statement} part="detail" /> : undefined}
        />
      </Section>

      <LessonPager conceptId="profit" />
      <NumberKey dataNote="Income statements from each company’s annual 10-K via SEC company facts." />
    </V3Page>
  );
}

/* ---------------- Lesson 5 · Net profit margin ---------------- */

export function V3MarginLesson({ data }: { data: IncomeLessonData }) {
  const lesson = getLesson("net-profit-margin");
  const apple = available(data.apple);
  const prior = available(data.applePriorYear);
  const fill = (income: ReconciledIncome) => `${Math.min(100, Math.max(0, income.derivation.displayPercent))}%`;

  return (
    <V3Page>
      <LessonTop lesson={lesson} />
      <Hero>
        {apple ? (
          <div className={styles.heroStack}>
            <Num kind="calculated" size="xl" source="FinPath calculated from Apple’s filing" value={perHundred(apple)}>
              of every $100 in sales, Apple kept in FY{apple.statement.statement.fiscalYear}
            </Num>
            <div className={styles.bar100} aria-hidden="true">
              <div className={styles.barTrack}>
                <div className={styles.barFill} style={{ width: fill(apple) }} />
              </div>
              <div className={styles.barScale}><span>$0</span><span>$100 of sales</span></div>
            </div>
          </div>
        ) : (
          <Unavailable>{data.apple?.state === "unavailable" ? data.apple.message : data.error} FinPath won’t show a guessed number.</Unavailable>
        )}
      </Hero>

      {apple ? (
        <Section label="How we got this number" title="Net income ÷ revenue, scaled to $100." tone="white">
          <Receipt>
            <ReceiptRow label="Net income">
              <Num kind="reported" size="sm" source="Apple reported" value={formatExactUsd(apple.derivation.netIncome)} />
            </ReceiptRow>
            <ReceiptRow label="÷ Revenue (total net sales)">
              <Num kind="reported" size="sm" source="Apple reported" value={formatExactUsd(apple.derivation.revenue)} />
            </ReceiptRow>
            <ReceiptRow label="× $100, before rounding">
              <Num kind="calculated" size="sm" source="FinPath calculated" value={`$${apple.derivation.verificationPercent.toFixed(3)}`} />
            </ReceiptRow>
            <ReceiptRow label="Rounded to one decimal">
              <Num kind="calculated" size="sm" source="FinPath calculated" value={perHundred(apple)} />
            </ReceiptRow>
            <SourceNote income={apple} />
          </Receipt>
        </Section>
      ) : null}

      <Section label="Compare" title="Last year, and other companies." tone="navy">
        <div className={styles.compareRows}>
          {[prior, ...data.others].map((result, index) => {
            if (index === 0 && !result) return null;
            if (!result) return null;
            const income = available(result as IncomeResult);
            return (
              <div key={`${result.company.ticker}-${index}`} className={styles.compareRow}>
                <span className={styles.compareName}>
                  <strong>{index === 0 ? `Apple, the year before` : result.company.name}</strong>
                  <small>{income ? period(income) : "—"}</small>
                </span>
                {income ? (
                  <div className={styles.compareValue}>
                    <Num kind="calculated" size="md" source="FinPath calculated" value={perHundred(income)}>
                      of every $100 in sales
                    </Num>
                    <div className={styles.barTrack} style={{ height: "1rem" }} aria-hidden="true">
                      <div className={styles.barFill} style={{ width: fill(income) }} />
                    </div>
                  </div>
                ) : (
                  <Num kind="unknown" size="sm" source="Not available yet" value="No reviewed income statement yet" />
                )}
              </div>
            );
          })}
        </div>
        {apple && data.others.some((other) => other.state === "available") ? (
          <p className={styles.fine}>
            Company years end in different months. Apple’s FY{apple.statement.statement.fiscalYear} ended{" "}
            {formatDate(apple.statement.statement.endDate)}
            {data.others
              .filter((other): other is ReconciledIncome => other.state === "available")
              .map((other) => `; ${other.company.name}’s FY${other.statement.statement.fiscalYear} ended ${formatDate(other.statement.statement.endDate)}`)
              .join("")}
            .
          </p>
        ) : null}
      </Section>

      {apple ? (
        <WorkItThrough title="Put net income on a $100 ruler">
          <ProfitMarginLearning
            derivation={apple.derivation}
            incomeStatement={apple.statement}
            part="practice"
            presentation={buildMarginPresentation(apple.derivation)}
          />
        </WorkItThrough>
      ) : null}

      <Section label="What you can say now" title="Your line for Part 2, complete." tone="bone">
        {apple ? (
          <SayLine
            conceptId="net-profit-margin"
            sentence={
              <>
                In FY{apple.statement.statement.fiscalYear}, Apple kept{" "}
                <InlineNum kind="reported">{formatBillions(apple.lines["net-income"])}</InlineNum> after all costs and taxes: about{" "}
                <InlineNum kind="calculated">{perHundred(apple)}</InlineNum> of every $100 in sales
                {prior ? (
                  <>
                    , compared with <InlineNum kind="calculated">{perHundred(prior)}</InlineNum> the year before
                  </>
                ) : null}
                .
              </>
            }
            lookAt={[
              "Companies that sell similar things. A software company and a retailer keep very different amounts.",
              "Several years, to see whether the margin is steady.",
              "What moved net income. Taxes or one-off items can shift it.",
            ]}
          />
        ) : (
          <Unavailable>This line stays empty until Apple’s figures load.</Unavailable>
        )}
      </Section>

      <Section label="Keep in mind" title="Three things." tone="white">
        <Notes
          notes={[
            "Keeping part of every $100 doesn’t mean that money is sitting in cash. That’s Part 3.",
            "A bigger company can still keep a smaller share of each $100.",
            "Company years can end in different months, so comparisons are close, not exact.",
          ]}
          more={
            apple ? (
              <>
                <ProfitMarginLearning
                  derivation={apple.derivation}
                  incomeStatement={apple.statement}
                  part="detail"
                  presentation={buildMarginPresentation(apple.derivation)}
                />
                <p>{apple.marginEvidence.calculation.roundingNote}</p>
              </>
            ) : undefined
          }
        />
      </Section>

      <LessonPager conceptId="net-profit-margin" />
      <NumberKey dataNote="Income statements from each company’s annual 10-K via SEC company facts. Margins are calculated by FinPath." />
    </V3Page>
  );
}
