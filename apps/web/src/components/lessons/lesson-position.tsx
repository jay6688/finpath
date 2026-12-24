import { BalanceSheetLearning } from "@/components/balance-sheet-learning";
import { CashDebtLearning } from "@/components/cash-debt-learning";
import {
  Block, FilingLine, Fine, KeepInMind, MoreDetail, PaperKey, Practice, Receipt, SourceLink, StepsAsText, Table, Unavailable, type Row,
} from "@/components/paper/below";
import { CompanySwitch } from "@/components/paper/company-choice";
import { Folds, LessonPage, playerProps, shortCompanyName } from "@/components/paper/lesson-page";
import { PaperLesson } from "@/components/paper/paper-lesson";
import { ThreeStatementsLearning } from "@/components/three-statements-learning";
import { apple10K, formatBillions, formatDate, formatExactUsd } from "@/components/v3/format";
import { nonCurrentSecuritiesBasis } from "@/lib/balance-sheet-learning";
import { getLesson } from "@/lib/lesson-catalog";
import { loadSheet, plans } from "@/lib/lesson-scenes/build";
import type { AvailablePosition } from "@/lib/lesson-scenes/part4";
import type { PositionLessonData, ThreeStatementsLessonData } from "@/lib/v3-data-b";

import { MaturityToggle } from "./maturity-toggle";

const liabilitiesKind = (entry: AvailablePosition) => (entry.balanceSheet.statement.liabilities.evidenceKind === "reported" ? "reported" : "calculated");

function current(data: PositionLessonData) {
  const entry = data.entries.find((item) => item.company.ticker === data.selected?.ticker);
  return {
    entry: entry?.state === "available" ? entry : null,
    message: <Unavailable>{entry?.state === "unavailable" ? entry.message : data.error} FinPath won’t show a guessed number.</Unavailable>,
  };
}

function Filing({ entry }: { entry: AvailablePosition }) {
  const { statement } = entry.balanceSheet;
  return <FilingLine company={entry.company.name} when={`on ${formatDate(statement.asOfDate)} · FY${statement.fiscalYear}`} filing={statement} />;
}

/* ---------------- Lesson 9 · Balance sheet ---------------- */

export function BalanceSheetLesson({ data }: { data: PositionLessonData }) {
  const { entry, message } = current(data);
  const plan = plans.balance(data);
  const statement = entry?.balanceSheet.statement;
  return (
    <LessonPage
      id="balance-sheet"
      companySlug={data.selected?.slug}
      player={
        <PaperLesson
          {...playerProps("balance-sheet", data.selected)}
          plan={plan}
          switcher={data.selected ? <CompanySwitch companies={data.companies} selected={data.selected} href={getLesson("balance-sheet").href} /> : undefined}
          unavailable={message}
        />
      }
    >
      <KeepInMind
        notes={[
          "A balance sheet is a snapshot of one day, not a whole year.",
          "Owing a lot isn’t automatically a problem; what matters is what it owes and when.",
          "What belongs to shareholders on the balance sheet isn’t the company’s market value.",
        ]}
        lookAt={[
          "Which of the things it owns could turn into cash quickly.",
          "What kinds of things it owes, and when they are due.",
          "The same snapshot on other dates.",
        ]}
      />
      <Block title="Where the numbers come from">
        {entry && statement ? (
          <Receipt
            title="Owned = owed + what belongs to shareholders"
            rows={[
              { ev: "reported", label: statement.assets.reportedLabel, value: formatExactUsd(statement.assets.value) },
              { ev: liabilitiesKind(entry), label: "Total liabilities", value: formatExactUsd(statement.liabilities.value) },
              ...statement.otherClaims.map((line): Row => ({ ev: "reported", label: line.reportedLabel, value: formatExactUsd(line.value) })),
              { ev: "reported", label: statement.equity.reportedLabel, value: formatExactUsd(statement.equity.value) },
            ]}
          >
            {statement.liabilities.evidenceKind === "derived" ? <Fine>Total liabilities: {statement.liabilities.formula}.</Fine> : null}
            <Filing entry={entry} />
          </Receipt>
        ) : null}
        <Table
          title="What each company owned and owed"
          head={["Company", "Owned", "Owed"]}
          rows={data.entries.map((item) =>
            item.state === "available"
              ? [
                  <>{item.company.name}<small>on {formatDate(item.balanceSheet.statement.asOfDate)}</small></>,
                  `■ ${formatBillions(item.balanceSheet.statement.assets.value)}`,
                  `${liabilitiesKind(item) === "reported" ? "■" : "▲"} ${formatBillions(item.balanceSheet.statement.liabilities.value)}`,
                ]
              : [<>{item.company.name}<small>{item.message}</small></>, "○", "○"],
          )}
        >
          <Fine>Each company reports on a different date, so these are snapshots from different days.</Fine>
        </Table>
        <PaperKey note="Balance sheets from each company’s annual 10-K via SEC company facts." />
      </Block>
      <Folds>
        {entry ? (
          <>
            <Practice title="One date, one picture of what it owns and owes">
              <BalanceSheetLearning balanceSheet={entry.balanceSheet} key={entry.company.ticker} part="practice" presentation={entry.position} />
            </Practice>
            <MoreDetail>
              <BalanceSheetLearning balanceSheet={entry.balanceSheet} key={entry.company.ticker} part="detail" presentation={entry.position} />
            </MoreDetail>
          </>
        ) : null}
        {plan ? <StepsAsText plan={plan} /> : null}
      </Folds>
    </LessonPage>
  );
}

/* ---------------- Lesson 10 · Cash and borrowings ---------------- */

function MaturityPractice({ entry }: { entry: AvailablePosition }) {
  const p = entry.cashDebt;
  if (p.cashAndSecuritiesStatus !== "calculated" && p.cashAndSecuritiesStatus !== "no-reviewed-securities") {
    return <Unavailable>A securities line couldn’t be classified, so FinPath can’t build this comparison.</Unavailable>;
  }
  const securities = p.cashAndSecuritiesStatus === "calculated" ? p.securityPositions : [];
  const sum = (items: typeof securities) => items.reduce((total, item) => total + item.amount, 0);
  const longer = securities.filter((item) => item.horizon === "non-current");
  return (
    <MaturityToggle
      key={entry.company.ticker}
      basis={nonCurrentSecuritiesBasis(entry.company.ticker)}
      borrowings={p.borrowingPosition.amount}
      cash={p.cashPosition.amount}
      companyName={shortCompanyName(entry.company.name)}
      currentSecurities={sum(securities.filter((item) => item.horizon === "current"))}
      nonCurrentSecurities={longer.length > 0 ? sum(longer) : null}
    />
  );
}

export function CashDebtLesson({ data }: { data: PositionLessonData }) {
  const { entry, message } = current(data);
  const plan = plans.cashDebt(data);
  const p = entry?.cashDebt;
  return (
    <LessonPage
      id="cash-and-debt"
      companySlug={data.selected?.slug}
      player={
        <PaperLesson
          {...playerProps("cash-and-debt", data.selected)}
          plan={plan}
          switcher={data.selected ? <CompanySwitch companies={data.companies} selected={data.selected} href={getLesson("cash-and-debt").href} /> : undefined}
          unavailable={message}
        />
      }
    >
      <KeepInMind
        notes={[
          "Borrowings here are a FinPath grouping of the company’s debt lines, not every amount it owes.",
          "Whether longer-dated securities count as “cash” can change the comparison.",
          "More cash than borrowings isn’t automatically safe, and less isn’t automatically risky.",
        ]}
        lookAt={[
          "When the borrowings are due, not just how big they are.",
          "When the securities mature, next to when the borrowings are due.",
          "Whether operating cash flow covers interest and repayments over time.",
        ]}
      />
      <Block title="Where the numbers come from">
        {entry && p ? (
          <Receipt
            title="Cash and securities on one side, borrowings on the other"
            rows={[
              { ev: "reported", label: p.cashPosition.label, note: formatBillions(p.cashPosition.amount), value: formatExactUsd(p.cashPosition.amount) },
              ...p.securityPositions.map((item): Row => ({
                ev: "reported",
                label: `${item.label}${item.horizon === "non-current" ? " (non-current)" : ""}`,
                note: formatBillions(item.amount),
                value: formatExactUsd(item.amount),
              })),
              ...(p.cashAndSecuritiesPosition
                ? [{ ev: "calculated" as const, label: "= Cash + marketable securities", value: formatExactUsd(p.cashAndSecuritiesPosition.amount) }]
                : []),
              { ev: "calculated", label: "Borrowings", note: entry.balanceSheet.statement.simpleBorrowings.formula, value: formatExactUsd(p.borrowingPosition.amount) },
            ]}
          >
            {p.cashAndSecuritiesStatus === "no-reviewed-securities" ? (
              <Fine>This balance sheet has no marketable securities line, so only cash is shown.</Fine>
            ) : p.cashAndSecuritiesStatus !== "calculated" ? (
              <Fine>A securities line couldn’t be classified, so only cash is shown. FinPath won’t guess the rest.</Fine>
            ) : null}
            <Filing entry={entry} />
          </Receipt>
        ) : null}
        <Table
          title="Cash and securities against borrowings, three companies"
          head={["Company", "Cash + securities", "Borrowings"]}
          rows={data.entries.map((item) => {
            if (item.state !== "available") return [<>{item.company.name}<small>{item.message}</small></>, "○", "○"];
            const total = item.cashDebt.cashAndSecuritiesPosition;
            return [
              <>{item.company.name}<small>on {formatDate(item.cashDebt.asOfDate)}{total ? "" : ", cash only"}</small></>,
              total ? `▲ ${formatBillions(total.amount)}` : `■ ${formatBillions(item.cashDebt.cashPosition.amount)}`,
              `▲ ${formatBillions(item.cashDebt.borrowingPosition.amount)}`,
            ];
          })}
        >
          <Fine>“Cash only” means the company’s balance sheet has no marketable securities line, so only cash is counted.</Fine>
        </Table>
        <PaperKey note="Balance sheets from each company’s annual 10-K via SEC company facts. Totals and borrowings are calculated by FinPath." />
      </Block>
      <Folds>
        {entry ? (
          <>
            <Practice title="Decide what counts as cash"><MaturityPractice entry={entry} /></Practice>
            <MoreDetail>
              <CashDebtLearning balanceSheet={entry.balanceSheet} key={`${entry.company.ticker}-detail`} part="detail" presentation={entry.cashDebt} />
            </MoreDetail>
          </>
        ) : null}
        {plan ? <StepsAsText plan={plan} /> : null}
      </Folds>
    </LessonPage>
  );
}

/* ---------------- Lesson 11 · Three statements ---------------- */

export function ThreeStatementsLesson({ data }: { data: ThreeStatementsLessonData }) {
  const connection = data.connection.state === "available" ? data.connection.data : null;
  const plan = plans.threeStatements(data);
  const v = connection?.values;
  const same = (a: number, b: number) => (a === b ? "Same" : "Different");
  return (
    <LessonPage
      id="three-statements-connect"
      player={
        <PaperLesson
          {...playerProps("three-statements-connect")}
          plan={plan}
          sheet={loadSheet()}
          unavailable={<Unavailable>{data.connection.state === "unavailable" ? data.connection.message : ""} FinPath won’t combine mismatched records.</Unavailable>}
        />
      }
    >
      <KeepInMind
        notes={[
          "The income statement and cash flow cover a year; the balance sheet is one day.",
          "Net income starts the cash flow statement, but cash and profit then go separate ways.",
          `FinPath has checked this connection for ${apple10K(connection?.filing.fiscalYear)} only.`,
        ]}
        lookAt={[
          "Whether the year’s cash change matches the gap between this year’s and last year’s balance sheets.",
          "Which activity moved cash the most.",
          "Profit, cash and position together, not one of them alone.",
        ]}
      />
      <Block title="Where the numbers come from">
        {connection && v ? (
          <>
            <Receipt
              title="Every link is a reported line from the same filing"
              rows={[
                { ev: "reported", label: "Cash from operations", note: formatBillions(v.operatingCashFlow), value: formatExactUsd(v.operatingCashFlow) },
                { ev: "reported", label: "Cash at the start of the year", value: formatExactUsd(v.beginningCash) },
                { ev: "reported", label: "+ Change in cash (operating + investing + financing)", value: formatExactUsd(v.netChangeInCash) },
                { ev: "reported", label: "= Cash at the end of the year", value: formatExactUsd(v.endingCash) },
              ]}
            >
              <Fine>
                {connection.company.name} · FY{connection.filing.fiscalYear} · Form {connection.filing.form} filed {formatDate(connection.filing.filedAt)} · accession{" "}
                {connection.filing.accession} · <SourceLink href={connection.filing.sourceUrl}>SEC filing</SourceLink>
              </Fine>
            </Receipt>
            <Table
              title="The same number, seen from two statements"
              head={["Figure", "■ One", "■ Other", "Match"]}
              rows={[
                [
                  <>Net income<small>income statement, cash flow statement</small></>,
                  formatBillions(connection.evidence.incomeNetIncome.reportedFact.value),
                  formatBillions(connection.evidence.cashFlowNetIncome.reportedFact.value),
                  same(connection.evidence.incomeNetIncome.reportedFact.value, connection.evidence.cashFlowNetIncome.reportedFact.value),
                ],
                [
                  <>Year-end cash<small>cash flow statement, balance sheet</small></>,
                  formatBillions(v.endingCash),
                  formatBillions(connection.evidence.balanceCash.reportedFact.value),
                  same(v.endingCash, connection.evidence.balanceCash.reportedFact.value),
                ],
              ]}
            />
          </>
        ) : null}
        <PaperKey note={`Income statement, cash flow statement and balance sheet from ${apple10K(connection?.filing.fiscalYear)} via SEC company facts.`} />
      </Block>
      <Folds>
        {connection ? (
          <>
            <Practice title="Which statement shows one day?"><ThreeStatementsLearning data={connection} part="practice" /></Practice>
            <MoreDetail><ThreeStatementsLearning data={connection} part="detail" /></MoreDetail>
          </>
        ) : null}
        {plan ? <StepsAsText plan={plan} /> : null}
      </Folds>
    </LessonPage>
  );
}
