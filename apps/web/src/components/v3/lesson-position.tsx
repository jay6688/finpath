import { BalanceSheetLearning } from "@/components/balance-sheet-learning";
import { CashDebtLearning } from "@/components/cash-debt-learning";
import { ThreeStatementsLearning } from "@/components/three-statements-learning";
import { formatBillions, formatDate, formatExactUsd } from "@/components/v3/format";
import { getLesson } from "@/lib/lesson-catalog";
import type { PositionEntry, PositionLessonData, ThreeStatementsLessonData } from "@/lib/v3-data-b";

import { LessonPager } from "./pager";
import {
  CompanySwitcher,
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
  shortCompanyName,
} from "./ui";
import styles from "./v3.module.css";

type AvailablePosition = Extract<PositionEntry, { state: "available" }>;

const available = (entry: PositionEntry | null | undefined): AvailablePosition | null =>
  entry?.state === "available" ? entry : null;

const liabilitiesKind = (entry: AvailablePosition) =>
  entry.balanceSheet.statement.liabilities.evidenceKind === "reported" ? "reported" : "calculated";

function FilingNote({ entry }: { entry: AvailablePosition }) {
  const s = entry.balanceSheet.statement;
  return (
    <p className={styles.fine}>
      {entry.company.name} · on {formatDate(s.asOfDate)} · Form {s.form} for FY{s.fiscalYear}, filed {formatDate(s.filedAt)} ·
      accession {s.accession} · <SourceLink href={s.sourceUrl}>SEC filing</SourceLink>
    </p>
  );
}

/* Sentence fragments so the Part 4 line grows lesson by lesson. */
function OwnOweClause({ entry }: { entry: AvailablePosition }) {
  const s = entry.balanceSheet.statement;
  return (
    <>
      On {formatDate(s.asOfDate)}, {shortCompanyName(entry.company.name)} owned{" "}
      <InlineNum kind="reported">{formatBillions(s.assets.value)}</InlineNum> and owed{" "}
      <InlineNum kind={liabilitiesKind(entry)}>{formatBillions(s.liabilities.value)}</InlineNum>.
    </>
  );
}

function CashBorrowClause({ entry }: { entry: AvailablePosition }) {
  const p = entry.cashDebt;
  const borrowings = <InlineNum kind="calculated">{formatBillions(p.borrowingPosition.amount)}</InlineNum>;
  if (p.cashAndSecuritiesStatus === "calculated" && p.cashAndSecuritiesPosition) {
    const securities = p.securityPositions.reduce((sum, item) => sum + item.amount, 0);
    return (
      <>
        {" "}It held <InlineNum kind="reported">{formatBillions(p.cashPosition.amount)}</InlineNum> in cash and{" "}
        <InlineNum kind="calculated">{formatBillions(securities)}</InlineNum> in marketable securities,{" "}
        <InlineNum kind="calculated">{formatBillions(p.cashAndSecuritiesPosition.amount)}</InlineNum> together, against {borrowings} in borrowings.
      </>
    );
  }
  if (p.cashAndSecuritiesStatus === "no-reviewed-securities") {
    return (
      <>
        {" "}It held <InlineNum kind="reported">{formatBillions(p.cashPosition.amount)}</InlineNum> in cash and cash equivalents
        (no marketable securities are counted here) against {borrowings} in borrowings.
      </>
    );
  }
  return (
    <>
      {" "}It held <InlineNum kind="reported">{formatBillions(p.cashPosition.amount)}</InlineNum> in cash and cash equivalents
      and {borrowings} in borrowings; a cash-and-securities total isn’t available.
    </>
  );
}

function NonCurrentNote({ entry }: { entry: AvailablePosition }) {
  const nonCurrent = entry.cashDebt.securityPositions.filter((item) => item.horizon === "non-current");
  if (nonCurrent.length === 0) return null;
  const amount = nonCurrent.reduce((sum, item) => sum + item.amount, 0);
  return (
    <p className={styles.sayNext}>
      {formatBillions(amount)} of those securities are non-current: the company doesn’t expect to turn them into cash within a year.
    </p>
  );
}

function PositionUnavailable({ entry, error }: { entry: PositionEntry | undefined; error: string | null }) {
  return (
    <Unavailable>
      {entry?.state === "unavailable" ? entry.message : error} FinPath won’t show a guessed number.
    </Unavailable>
  );
}

/* ---------------- Lesson 9 · Balance sheet ---------------- */

export function V3BalanceSheetLesson({ data }: { data: PositionLessonData }) {
  const lesson = getLesson("balance-sheet");
  const entry = data.entries.find((item) => item.company.ticker === data.selected?.ticker);
  const current = available(entry);
  const max = Math.max(...data.entries.flatMap((item) => (item.state === "available" ? [item.balanceSheet.statement.assets.value] : [0])));

  return (
    <V3Page>
      <LessonTop lesson={lesson} />
      <Hero>
        {data.selected ? (
          <CompanySwitcher companies={data.companies} selectedTicker={data.selected.ticker} hrefFor={(slug) => `${lesson.href}?company=${slug}`} />
        ) : null}
        {current ? (
          <div className={styles.heroPair}>
            <Num kind="reported" size="xl" source={`${current.company.name} reported · total assets`} value={formatBillions(current.balanceSheet.statement.assets.value)}>
              owned on {formatDate(current.balanceSheet.statement.asOfDate)}
            </Num>
            <Num
              kind={liabilitiesKind(current)}
              size="lg"
              source={liabilitiesKind(current) === "reported" ? "Company reported · total liabilities" : "FinPath calculated · total liabilities"}
              value={formatBillions(current.balanceSheet.statement.liabilities.value)}
            >
              owed on the same day
            </Num>
          </div>
        ) : (
          <PositionUnavailable entry={entry} error={data.error} />
        )}
      </Hero>

      {current ? (
        <Section label="How we got these numbers" title="Owned = owed + what belongs to shareholders." tone="white">
          <Receipt>
            <ReceiptRow label={current.balanceSheet.statement.assets.reportedLabel}>
              <Num kind="reported" size="sm" source="Company reported" value={formatExactUsd(current.balanceSheet.statement.assets.value)} />
            </ReceiptRow>
            <ReceiptRow label="Total liabilities">
              <Num
                kind={liabilitiesKind(current)}
                size="sm"
                source={liabilitiesKind(current) === "reported" ? "Company reported" : "FinPath calculated"}
                value={formatExactUsd(current.balanceSheet.statement.liabilities.value)}
              />
            </ReceiptRow>
            {current.balanceSheet.statement.otherClaims.map((line) => (
              <ReceiptRow key={line.id} label={line.reportedLabel}>
                <Num kind="reported" size="sm" source="Company reported" value={formatExactUsd(line.value)} />
              </ReceiptRow>
            ))}
            <ReceiptRow label={current.balanceSheet.statement.equity.reportedLabel}>
              <Num kind="reported" size="sm" source="Company reported" value={formatExactUsd(current.balanceSheet.statement.equity.value)} />
            </ReceiptRow>
            {current.balanceSheet.statement.liabilities.evidenceKind === "derived" ? (
              <p className={styles.fine}>Total liabilities: {current.balanceSheet.statement.liabilities.formula}.</p>
            ) : null}
            <FilingNote entry={current} />
          </Receipt>
        </Section>
      ) : null}

      <Section label="Compare" title="What each company owned and owed." tone="navy">
        <div className={styles.compareRows}>
          {data.entries.map((item) => (
            <div key={item.company.ticker} className={styles.compareRow} data-selected={item.company.ticker === data.selected?.ticker ? "" : undefined}>
              <span className={styles.compareName}>
                <strong>{item.company.name}</strong>
                <small>{item.state === "available" ? `on ${formatDate(item.balanceSheet.statement.asOfDate)}` : "—"}</small>
              </span>
              {item.state === "available" ? (
                <div className={styles.compareValue}>
                  <span className={styles.pairRow}>
                    <Num kind="reported" size="sm" source="Owned" value={formatBillions(item.balanceSheet.statement.assets.value)} />
                    <Num kind={liabilitiesKind(item)} size="sm" source="Owed" value={formatBillions(item.balanceSheet.statement.liabilities.value)} />
                  </span>
                  <div className={styles.barTrack} aria-hidden="true">
                    <div className={`${styles.barFill} ${styles.barFillReported}`} style={{ width: `${max > 0 ? (item.balanceSheet.statement.assets.value / max) * 100 : 0}%` }} />
                  </div>
                </div>
              ) : (
                <Num kind="unknown" size="sm" source="Not available yet" value={item.message} />
              )}
            </div>
          ))}
        </div>
        <p className={styles.fine}>Each company reports on a different date, so these are snapshots from different days.</p>
      </Section>

      {current ? (
        <WorkItThrough title="One date, one picture of what it owns and owes">
          <BalanceSheetLearning balanceSheet={current.balanceSheet} part="practice" presentation={current.position} />
        </WorkItThrough>
      ) : null}

      <Section label="What you can say now" title="Your line for Part 4, started." tone="bone">
        {current ? (
          <SayLine
            conceptId="balance-sheet"
            sentence={<OwnOweClause entry={current} />}
            lookAt={[
              "Which of the things it owns could turn into cash quickly.",
              "What kinds of things it owes, and when they are due.",
              "The same snapshot on other dates.",
            ]}
          />
        ) : (
          <Unavailable>This line stays empty until the balance sheet loads.</Unavailable>
        )}
      </Section>

      <Section label="Keep in mind" title="Three things." tone="white">
        <Notes
          notes={[
            "A balance sheet is a snapshot of one day, not a whole year.",
            "Owing a lot isn’t automatically a problem; what matters is what it owes and when.",
            "What belongs to shareholders on the balance sheet isn’t the company’s market value.",
          ]}
          more={current ? <BalanceSheetLearning balanceSheet={current.balanceSheet} part="detail" presentation={current.position} /> : undefined}
        />
      </Section>

      <LessonPager conceptId="balance-sheet" companySlug={data.selected?.slug} />
      <NumberKey dataNote="Balance sheets from each company’s annual 10-K via SEC company facts." />
    </V3Page>
  );
}

/* ---------------- Lesson 10 · Cash and borrowings ---------------- */

export function V3CashDebtLesson({ data }: { data: PositionLessonData }) {
  const lesson = getLesson("cash-and-debt");
  const entry = data.entries.find((item) => item.company.ticker === data.selected?.ticker);
  const current = available(entry);

  return (
    <V3Page>
      <LessonTop lesson={lesson} />
      <Hero>
        {data.selected ? (
          <CompanySwitcher companies={data.companies} selectedTicker={data.selected.ticker} hrefFor={(slug) => `${lesson.href}?company=${slug}`} />
        ) : null}
        {current ? (
          <div className={styles.heroPair}>
            {current.cashDebt.cashAndSecuritiesPosition ? (
              <Num kind="calculated" size="xl" source="FinPath calculated · cash + marketable securities" value={formatBillions(current.cashDebt.cashAndSecuritiesPosition.amount)}>
                held on {formatDate(current.cashDebt.asOfDate)}
              </Num>
            ) : (
              <Num kind="reported" size="xl" source="Company reported · cash and cash equivalents" value={formatBillions(current.cashDebt.cashPosition.amount)}>
                held on {formatDate(current.cashDebt.asOfDate)}
                {current.cashDebt.cashAndSecuritiesStatus === "no-reviewed-securities" ? " · no marketable securities are counted" : " · a cash-and-securities total isn’t available"}
              </Num>
            )}
            <Num kind="calculated" size="lg" source="FinPath calculated · borrowings" value={formatBillions(current.cashDebt.borrowingPosition.amount)}>
              borrowed on the same day
            </Num>
          </div>
        ) : (
          <PositionUnavailable entry={entry} error={data.error} />
        )}
      </Hero>

      {current ? (
        <Section label="How we got these numbers" title="Cash and securities on one side, borrowings on the other." tone="white">
          <Receipt>
            <ReceiptRow label={current.cashDebt.cashPosition.label}>
              <Num kind="reported" size="sm" source="Company reported" value={formatExactUsd(current.cashDebt.cashPosition.amount)} />
            </ReceiptRow>
            {current.cashDebt.securityPositions.map((item) => (
              <ReceiptRow key={item.id} label={`${item.label}${item.horizon === "non-current" ? " (beyond a year)" : ""}`}>
                <Num kind="reported" size="sm" source="Company reported" value={formatExactUsd(item.amount)} />
              </ReceiptRow>
            ))}
            {current.cashDebt.cashAndSecuritiesPosition ? (
              <ReceiptRow label="= Cash + marketable securities">
                <Num kind="calculated" size="sm" source="FinPath calculated" value={formatExactUsd(current.cashDebt.cashAndSecuritiesPosition.amount)} />
              </ReceiptRow>
            ) : null}
            <ReceiptRow label={`Borrowings (${current.balanceSheet.statement.simpleBorrowings.formula})`}>
              <Num kind="calculated" size="sm" source="FinPath calculated" value={formatExactUsd(current.cashDebt.borrowingPosition.amount)} />
            </ReceiptRow>
            <FilingNote entry={current} />
          </Receipt>
        </Section>
      ) : null}

      <Section label="Compare" title="Cash and securities against borrowings, three companies." tone="navy">
        <div className={styles.compareRows}>
          {data.entries.map((item) => (
            <div key={item.company.ticker} className={styles.compareRow} data-selected={item.company.ticker === data.selected?.ticker ? "" : undefined}>
              <span className={styles.compareName}>
                <strong>{item.company.name}</strong>
                <small>{item.state === "available" ? `on ${formatDate(item.cashDebt.asOfDate)}` : "—"}</small>
              </span>
              {item.state === "available" ? (
                <span className={styles.pairRow}>
                  {item.cashDebt.cashAndSecuritiesPosition ? (
                    <Num kind="calculated" size="sm" source="Cash + securities" value={formatBillions(item.cashDebt.cashAndSecuritiesPosition.amount)} />
                  ) : (
                    <Num kind="reported" size="sm" source="Cash only" value={formatBillions(item.cashDebt.cashPosition.amount)} />
                  )}
                  <Num kind="calculated" size="sm" source="Borrowings" value={formatBillions(item.cashDebt.borrowingPosition.amount)} />
                </span>
              ) : (
                <Num kind="unknown" size="sm" source="Not available yet" value={item.message} />
              )}
            </div>
          ))}
        </div>
        <p className={styles.fine}>“Cash only” means the company’s reviewed balance sheet has no marketable securities line, so only cash is counted.</p>
      </Section>

      {current ? (
        <WorkItThrough title="Put the positions side by side">
          <CashDebtLearning balanceSheet={current.balanceSheet} key={`${current.company.ticker}-practice`} part="practice" presentation={current.cashDebt} />
        </WorkItThrough>
      ) : null}

      <Section label="What you can say now" title="Your line for Part 4, continued." tone="bone">
        {current ? (
          <SayLine
            conceptId="cash-and-debt"
            sentence={
              <>
                <OwnOweClause entry={current} />
                <CashBorrowClause entry={current} />
              </>
            }
            lookAt={[
              "When the borrowings are due, not just how big they are.",
              "How much of the cash and securities can be used within a year.",
              "Whether operating cash flow covers interest and repayments over time.",
            ]}
          />
        ) : (
          <Unavailable>This line stays empty until the balance sheet loads.</Unavailable>
        )}
        {current ? <NonCurrentNote entry={current} /> : null}
      </Section>

      <Section label="Keep in mind" title="Three things." tone="white">
        <Notes
          notes={[
            "Borrowings here are a FinPath grouping of the company’s debt lines, not every amount it owes.",
            "Non-current securities aren’t expected to become cash within a year.",
            "More cash than borrowings isn’t automatically safe, and less isn’t automatically risky.",
          ]}
          more={current ? <CashDebtLearning balanceSheet={current.balanceSheet} key={`${current.company.ticker}-detail`} part="detail" presentation={current.cashDebt} /> : undefined}
        />
      </Section>

      <LessonPager conceptId="cash-and-debt" companySlug={data.selected?.slug} />
      <NumberKey dataNote="Balance sheets from each company’s annual 10-K via SEC company facts. Totals and borrowings are calculated by FinPath." />
    </V3Page>
  );
}

/* ---------------- Lesson 11 · Three statements ---------------- */

export function V3ThreeStatementsLesson({ data }: { data: ThreeStatementsLessonData }) {
  const lesson = getLesson("three-statements-connect");
  const connection = data.connection.state === "available" ? data.connection.data : null;
  const position = available(data.applePosition);
  const v = connection?.values;
  const balanceCash = connection?.evidence.balanceCash.reportedFact.value;
  const sameCash = connection && balanceCash === v?.endingCash;

  const chainSteps = connection && v
    ? ([
        ["Income statement", "Net income", v.netIncome, `FY${connection.filing.fiscalYear}`],
        ["Cash flow statement", "Cash from operations", v.operatingCashFlow, `FY${connection.filing.fiscalYear}`],
        ["Cash flow statement", "Change in cash, all activities", v.netChangeInCash, `FY${connection.filing.fiscalYear}`],
        ["Cash flow statement", "Cash at year end", v.endingCash, `on ${formatDate(connection.filing.endDate)}`],
        ["Balance sheet", "Cash on the balance sheet", balanceCash ?? 0, `on ${formatDate(connection.filing.asOfDate)}`],
      ] as const)
    : [];

  return (
    <V3Page>
      <LessonTop lesson={lesson} />
      <Hero>
        {connection ? (
          <ol className={styles.chain} aria-label="How Apple’s three statements connect">
            {chainSteps.map(([statement, label, amount, when]) => (
              <li key={label}>
                <span className={styles.chainStatement}>{statement}</span>
                <Num kind="reported" size="md" source={label} value={`${label.startsWith("Change") && amount >= 0 ? "+" : ""}${formatBillions(amount)}`}>
                  {when}
                </Num>
              </li>
            ))}
          </ol>
        ) : (
          <Unavailable>{data.connection.state === "unavailable" ? data.connection.message : ""} FinPath won’t combine mismatched records.</Unavailable>
        )}
      </Hero>

      {connection && v ? (
        <Section label="How we got these numbers" title="Every link is a reported line from the same filing." tone="white">
          <Receipt>
            <ReceiptRow label="Cash at the start of the year">
              <Num kind="reported" size="sm" source="Apple reported" value={formatExactUsd(v.beginningCash)} />
            </ReceiptRow>
            <ReceiptRow label="+ Change in cash (operating + investing + financing)">
              <Num kind="reported" size="sm" source="Apple reported" value={formatExactUsd(v.netChangeInCash)} />
            </ReceiptRow>
            <ReceiptRow label="= Cash at the end of the year">
              <Num kind="reported" size="sm" source="Apple reported" value={formatExactUsd(v.endingCash)} />
            </ReceiptRow>
            <p className={styles.fine}>
              {connection.company.name} · FY{connection.filing.fiscalYear} · Form {connection.filing.form} filed {formatDate(connection.filing.filedAt)} · accession{" "}
              {connection.filing.accession} · <SourceLink href={connection.filing.sourceUrl}>SEC filing</SourceLink>
            </p>
          </Receipt>
        </Section>
      ) : null}

      {connection && v ? (
        <Section label="Compare" title="The same number, seen from two statements." tone="navy">
          <div className={styles.tableScroll}>
            <table className={styles.dataTable}>
              <caption className={styles.srOnly}>Figures that appear in two statements</caption>
              <thead>
                <tr>
                  <th scope="col">Figure</th>
                  <th scope="col" className={styles.n}>■ One statement</th>
                  <th scope="col" className={styles.n}>■ The other</th>
                  <th scope="col">Match</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Net income (income statement · cash flow statement)</th>
                  <td className={styles.n}>{formatBillions(connection.evidence.incomeNetIncome.reportedFact.value)}</td>
                  <td className={styles.n}>{formatBillions(connection.evidence.cashFlowNetIncome.reportedFact.value)}</td>
                  <td>{connection.evidence.incomeNetIncome.reportedFact.value === connection.evidence.cashFlowNetIncome.reportedFact.value ? "Same" : "Different"}</td>
                </tr>
                <tr>
                  <th scope="row">Year-end cash (cash flow statement · balance sheet)</th>
                  <td className={styles.n}>{formatBillions(v.endingCash)}</td>
                  <td className={styles.n}>{balanceCash === undefined ? "—" : formatBillions(balanceCash)}</td>
                  <td>{sameCash ? "Same" : "Different"}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </Section>
      ) : null}

      {connection ? (
        <WorkItThrough title="Trace each connection yourself">
          <ThreeStatementsLearning data={connection} part="practice" />
        </WorkItThrough>
      ) : null}

      <Section label="What you can say now" title="Your line for Part 4, complete." tone="bone">
        {connection && v && position ? (
          <SayLine
            conceptId="three-statements-connect"
            sentence={
              <>
                <OwnOweClause entry={position} />
                <CashBorrowClause entry={position} />{" "}
                Over FY{connection.filing.fiscalYear}, cash changed by{" "}
                <InlineNum kind="reported">{`${v.netChangeInCash >= 0 ? "+" : ""}${formatBillions(v.netChangeInCash)}`}</InlineNum>, from{" "}
                <InlineNum kind="reported">{formatBillions(v.beginningCash)}</InlineNum> to{" "}
                <InlineNum kind="reported">{formatBillions(v.endingCash)}</InlineNum>
                {sameCash ? ", the same cash figure the balance sheet shows." : `; the balance sheet shows ${balanceCash === undefined ? "a different figure" : formatBillions(balanceCash)} for cash.`}
              </>
            }
            lookAt={[
              "Whether the year’s cash change matches the gap between this year’s and last year’s balance sheets.",
              "Which activity moved cash the most.",
              "Profit, cash and position together, not one of them alone.",
            ]}
          />
        ) : (
          <Unavailable>This line stays empty until all three statements load.</Unavailable>
        )}
        {position ? <NonCurrentNote entry={position} /> : null}
      </Section>

      <Section label="Keep in mind" title="Three things." tone="white">
        <Notes
          notes={[
            "The income statement and cash flow cover a year; the balance sheet is one day.",
            "Net income starts the cash flow statement, but cash and profit then go separate ways.",
            "This connection is reviewed for Apple FY2025 only.",
          ]}
          more={connection ? <ThreeStatementsLearning data={connection} part="detail" /> : undefined}
        />
      </Section>

      <LessonPager conceptId="three-statements-connect" />
      <NumberKey dataNote="Income statement, cash flow statement and balance sheet from Apple’s FY2025 10-K via SEC company facts." />
    </V3Page>
  );
}
