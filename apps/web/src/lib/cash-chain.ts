// What lessons 6-8 and the company page need from one company's year: net income,
// the cash flow totals and free cash flow, all from one filing.
import type { CompanyCashFlowStatement, CompanyIncomeStatement } from "./api.ts";
import type { CapstoneData } from "./capstone-data.ts";
import {
  deriveSimpleFreeCashFlow,
  validateCompleteCashFlowStatement,
} from "./cash-flow-learning.ts";
import {
  buildFreeCashFlowEvidence,
  reportedFactFromStatementLine,
  type ReportedEvidence,
} from "./evidence.ts";
import { cashBalanceEvidence, durationEvidence } from "./three-statements.ts";

export type CashChain = {
  company: { ticker: string; name: string };
  filing: Omit<CapstoneData["filing"], "asOfDate">;
  netIncome: ReportedEvidence;
  cash: CapstoneData["cash"];
  /** The filing's own exchange-rate line; null when the statement has none. */
  exchangeRateEffect: ReportedEvidence | null;
};

/** Apple's chain is the reviewed checkup package, which has no exchange-rate line. */
export function cashChainFromCapstone(data: CapstoneData): CashChain {
  return {
    company: data.company,
    filing: data.filing,
    netIncome: data.performance.netIncome,
    cash: data.cash,
    exchangeRateEffect: null,
  };
}

/** Joins two reviewed statements, or throws when they are not the same filing and year. */
export function buildCashChain(
  incomeStatement: CompanyIncomeStatement,
  cashFlowStatement: CompanyCashFlowStatement,
  expected: { ticker: string; cik: string; fiscalYear: number; accession: string },
): CashChain {
  const income = incomeStatement.statement;
  const cashFlow = cashFlowStatement.statement;
  validateCompleteCashFlowStatement(cashFlow, expected);

  const companies = [incomeStatement.company, cashFlowStatement.company];
  if (companies.some(({ ticker, cik }) => ticker !== expected.ticker || cik !== expected.cik)) {
    throw new Error("The cash flow and income statements must belong to the selected company.");
  }
  const sameFiling = (["fiscalYear", "startDate", "endDate", "form", "filedAt", "accession", "sourceUrl", "currency"] as const).every(
    (field) => income[field] === cashFlow[field],
  );
  if (!sameFiling) {
    throw new Error("The cash flow and income statements must come from the same filing and period.");
  }
  if (
    reportedFactFromStatementLine(income, "net-income").value !==
    reportedFactFromStatementLine(cashFlow, "net-income").value
  ) {
    throw new Error("Net income does not match between the income statement and the cash flow statement.");
  }

  const freeCashFlow = buildFreeCashFlowEvidence({
    cashFlowStatement,
    derivation: deriveSimpleFreeCashFlow(cashFlow),
  });
  const movement = cashFlow.cashMovement;
  return {
    company: cashFlowStatement.company,
    filing: {
      fiscalYear: cashFlow.fiscalYear,
      startDate: cashFlow.startDate,
      endDate: cashFlow.endDate,
      form: cashFlow.form,
      filedAt: cashFlow.filedAt,
      accession: cashFlow.accession,
      sourceUrl: cashFlow.sourceUrl,
    },
    netIncome: durationEvidence(incomeStatement, "net-income", "Net Income"),
    cash: {
      operatingCashFlow: freeCashFlow.inputs[0],
      freeCashFlow,
      activityEvidence: {
        operating: durationEvidence(cashFlowStatement, "cash-generated-by-operating-activities", "Operating Cash Flow"),
        investing: durationEvidence(cashFlowStatement, "cash-generated-by-investing-activities", "Investing Cash Flow"),
        financing: durationEvidence(cashFlowStatement, "cash-used-in-financing-activities", "Financing Cash Flow"),
        reportedChange: durationEvidence(cashFlowStatement, "net-change-in-cash", "Net change in cash"),
        beginningBalance: cashBalanceEvidence(cashFlowStatement, movement.beginningCash, "beginning-cash", "Beginning cash"),
        endingBalance: cashBalanceEvidence(cashFlowStatement, movement.endingCash, "ending-cash", "Ending cash"),
      },
    },
    exchangeRateEffect: movement.exchangeRateEffect
      ? durationEvidence(cashFlowStatement, "effect-of-exchange-rates", "Effect of exchange rates on cash")
      : null,
  };
}
