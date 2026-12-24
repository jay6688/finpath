// Every lesson plan built from the two API snapshots (exactly what the real API
// answers), so tests check the words and drawings a learner gets.
import { readFileSync } from "node:fs";

import { businessModelProfiles, buildRevenueOriginTrace } from "../src/content/business-models/index.ts";
import { howItGetsPaidShort } from "../src/components/v3/business-sentences.ts";
import { buildBalanceSheetPresentation, buildCashDebtPresentation } from "../src/lib/balance-sheet-learning.ts";
import { buildCapstoneData } from "../src/lib/capstone-data.ts";
import { buildCashChain } from "../src/lib/cash-chain.ts";
import { buildCashActivityPresentation } from "../src/lib/cash-flow-learning.ts";
import { cashFlowProfile } from "../src/lib/cash-flow-profiles.ts";
import { buildRevenueGrowthRows, orderRevenueSeries } from "../src/lib/history-insight.ts";
import { checkupSheet, closePart } from "../src/lib/lesson-scenes/close.ts";
import { businessModelPlan, growthPlan, revenuePlan } from "../src/lib/lesson-scenes/part1.ts";
import { marginPlan, profitPlan } from "../src/lib/lesson-scenes/part2.ts";
import { activityPlan, freeCashPlan, operatingCashPlan } from "../src/lib/lesson-scenes/part3.ts";
import { balancePlan, cashDebtPlan, threeStatementsPlan } from "../src/lib/lesson-scenes/part4.ts";
import { epsPlan, marketCapPlan, pePlan } from "../src/lib/lesson-scenes/part5.ts";
import { buildOperatingCashFlowPresentation } from "../src/lib/operating-cash-flow.ts";
import { deriveNetProfitMargin } from "../src/lib/profit-margin.ts";
import { buildThreeStatementConnectionData } from "../src/lib/three-statements.ts";

const read = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8"));
export const snapshots = () => ({ AAPL: read("./aapl-api-snapshot.json"), MSFT: read("./msft-api-snapshot.json") });

const identity = (company) => ({ ticker: company.ticker, name: company.name, slug: company.ticker.toLowerCase() });
const profileOf = (ticker) => businessModelProfiles.find((profile) => profile.company.ticker === ticker);

export function revenueEntry(overview) {
  const series = orderRevenueSeries(overview.series);
  return { state: "available", company: identity(overview.company), latest: series.at(-1), series, growth: buildRevenueGrowthRows(series), dataState: "live", retrievedAt: "", newerFiling: null };
}

export function incomeEntry(statement) {
  return {
    state: "available",
    company: identity(statement.company),
    statement,
    lines: Object.fromEntries(statement.statement.lines.map((line) => [line.id, line.value])),
    derivation: deriveNetProfitMargin(statement.statement),
    marginEvidence: null,
  };
}

export const positionEntry = (balanceSheet) => ({
  state: "available",
  company: identity(balanceSheet.company),
  balanceSheet,
  position: buildBalanceSheetPresentation(balanceSheet),
  cashDebt: buildCashDebtPresentation(balanceSheet),
});

export function chainOf(snapshot) {
  const { statement } = snapshot.cashFlowStatement;
  const { ticker, cik } = snapshot.cashFlowStatement.company;
  return buildCashChain(snapshot.incomeStatement, snapshot.cashFlowStatement, { ticker, cik, fiscalYear: statement.fiscalYear, accession: statement.accession });
}

const question = "?";
const unchecked = (name, ticker) => ({ state: "unavailable", company: { name, ticker, slug: ticker.toLowerCase() }, message: "Not checked", fiscalYear: null });

/** All plans for one company, by lesson number; null where the lesson is Apple only. */
export function plansFor(ticker, data = snapshots()) {
  const snapshot = data[ticker];
  const apple = data.AAPL;
  const company = identity(snapshot.overview.company);
  const profile = profileOf(ticker);
  const revenue = revenueEntry(snapshot.overview);
  const chain = chainOf(snapshot);
  const appleChain = chainOf(apple);
  const { statement } = snapshot.cashFlowStatement;
  const { equipment } = cashFlowProfile(ticker);
  const entries = Object.values(data).map((item) => positionEntry(item.balanceSheet));
  const entry = positionEntry(snapshot.balanceSheet);
  const income = incomeEntry(snapshot.incomeStatement);
  const profileYear = revenue.series.find((fact) => fact.fiscalYear === profile.filing.fiscalYear);
  const isApple = ticker === "AAPL";
  return {
    1: businessModelPlan({ selected: { profile, trace: buildRevenueOriginTrace(profile) }, revenue: { state: "available", fact: profileYear } }, question),
    2: revenuePlan([...Object.values(data).map((item) => revenueEntry(item.overview)), unchecked("Walmart Inc.", "WMT")], ticker, question),
    3: closePart(growthPlan(revenue, howItGetsPaidShort(profile), question), 1),
    4: isApple ? profitPlan(income, question) : null,
    5: isApple ? closePart(marginPlan({ apple: income, applePriorYear: null, others: [incomeEntry(data.MSFT.incomeStatement), unchecked("Walmart Inc.", "WMT")] }, question), 2) : null,
    6: operatingCashPlan({ company, chain, apple: appleChain, presentation: buildOperatingCashFlowPresentation(statement, ticker), question }),
    7: activityPlan({ company, chain, apple: appleChain, presentation: buildCashActivityPresentation(statement, { fiscalYear: statement.fiscalYear, accession: statement.accession, ticker }), equipment: equipment.full, question }),
    8: closePart(freeCashPlan({ company, chain, equipment: equipment.full, question }), 3),
    9: balancePlan(entry, entries, question),
    10: cashDebtPlan(entry, question),
    11: isApple ? closePart(threeStatementsPlan(buildThreeStatementConnectionData({ incomeStatement: snapshot.incomeStatement, cashFlowStatement: snapshot.cashFlowStatement, balanceSheet: snapshot.balanceSheet }), entry, question), 4) : null,
    12: epsPlan(company, snapshot.earningsPerShare, question),
    13: marketCapPlan(company, snapshot.sharesOutstanding, question),
    14: closePart(pePlan(company, snapshot.earningsPerShare, question), 5),
  };
}

export function appleSheet(data = snapshots()) {
  const { AAPL } = data;
  const capstone = buildCapstoneData({ businessProfile: structuredClone(profileOf("AAPL")), ...structuredClone(AAPL) });
  return checkupSheet({ state: "available", capstone, position: positionEntry(AAPL.balanceSheet), income: incomeEntry(AAPL.incomeStatement), priorIncome: null });
}
