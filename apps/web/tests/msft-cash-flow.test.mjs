/* Microsoft's cash flow in lessons 6-8, read from the API snapshot that
   apps/api/tests/test_web_snapshot.py builds from the real SEC data. */

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { buildCashChain } from "../src/lib/cash-chain.ts";
import {
  buildCashActivityPresentation,
  buildFreeCashFlowPresentation,
  CashFlowLearningDataError,
  validateCompleteCashFlowStatement,
} from "../src/lib/cash-flow-learning.ts";
import { cashFlowProfile } from "../src/lib/cash-flow-profiles.ts";
import {
  buildOperatingCashFlowPresentation,
  OperatingCashFlowDataError,
  validateCashFlowStatementForLesson,
} from "../src/lib/operating-cash-flow.ts";

const readJson = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), "utf8"));
const [msft, aapl] = await Promise.all([readJson("./msft-api-snapshot.json"), readJson("./aapl-api-snapshot.json")]);
const contents = await Promise.all(
  ["operating-cash-flow", "investing-financing", "free-cash-flow"].map((name) =>
    readJson(`../src/content/cash-flow-lessons/msft-${name}-fy2026.json`),
  ),
);
const [operatingContent, activityContent, freeContent] = contents;

const statement = msft.cashFlowStatement.statement;
const { cik } = msft.cashFlowStatement.company;
const expected = { fiscalYear: statement.fiscalYear, accession: statement.accession, ticker: "MSFT" };
const linesOf = (id) => statement.sections.find((section) => section.id === id).lines;
const total = (id) => linesOf(id).at(-1).value;
const add = (values) => values.reduce((sum, value) => sum + value, 0);
const changed = (edit) => {
  const copy = structuredClone(statement);
  edit(copy);
  return copy;
};

test("Microsoft's statement passes its own reviewed layout and no other company's", () => {
  assert.doesNotThrow(() => validateCompleteCashFlowStatement(statement, expected));
  assert.throws(() => validateCashFlowStatementForLesson(statement, { ...expected, ticker: "AAPL" }), OperatingCashFlowDataError);
  assert.throws(() => validateCashFlowStatementForLesson(statement, { ...expected, ticker: "WMT" }), /No reviewed cash flow statement layout/);
  // The link must sit in Microsoft's own folder, not in the filing agent's.
  assert.equal(cashFlowProfile("MSFT").cik, cik);
  const wrongFolder = changed((copy) => (copy.sourceUrl = copy.sourceUrl.replace("/789019/", "/1193125/")));
  assert.throws(() => validateCashFlowStatementForLesson(wrongFolder, expected), OperatingCashFlowDataError);
  assert.equal(cashFlowProfile("WMT"), null);
  assert.equal(cashFlowProfile("toString"), null);
});

test("lesson 6 groups add up Microsoft's own rows and reach its operating total exactly", () => {
  const presentation = buildOperatingCashFlowPresentation(statement, "MSFT");
  const [adjustments, changes] = presentation.adjustmentGroups;
  assert.deepEqual([adjustments.id, changes.id], ["net-income-adjustments", "operating-timing-effects"]);
  assert.deepEqual([adjustments.lines.length, changes.lines.length], [4, 9]);
  assert.deepEqual(
    [...adjustments.lines, ...changes.lines].map(({ id, amount }) => [id, amount]),
    linesOf("operating").slice(1, -1).map(({ id, value }) => [id, value]),
  );
  assert.equal(presentation.startingPoint.amount + adjustments.amount + changes.amount, total("operating"));
  assert.equal(presentation.startingPoint.amount, msft.incomeStatement.statement.lines.find(({ id }) => id === "net-income").value);
});

test("the three activities alone miss the reported change; with the exchange-rate line they match it", () => {
  const presentation = buildCashActivityPresentation(statement, expected);
  const activities = add(presentation.activities.map(({ amount }) => amount));
  const effect = statement.cashMovement.exchangeRateEffect.value;
  assert.notEqual(effect, 0);
  assert.notEqual(activities, statement.cashMovement.netChange.value);
  assert.equal(activities + effect, statement.cashMovement.netChange.value);
  assert.equal(presentation.exchangeRates.amount, effect);
  assert.equal(presentation.exchangeRates.kind, "reported-exchange-rate-effect");
});

test("a missing, unexpected or changed exchange-rate line is refused, never read as zero", () => {
  const fails = (value, options) => assert.throws(() => validateCompleteCashFlowStatement(value, options), CashFlowLearningDataError);
  fails(changed((copy) => (copy.cashMovement.exchangeRateEffect = null)), expected);
  fails(changed((copy) => delete copy.cashMovement.exchangeRateEffect), expected);
  fails(changed((copy) => (copy.cashMovement.exchangeRateEffect.value += 1_000_000)), expected);

  const apple = aapl.cashFlowStatement.statement;
  const appleExpected = { fiscalYear: apple.fiscalYear, accession: apple.accession };
  assert.equal(apple.cashMovement.exchangeRateEffect, null);
  assert.equal(buildCashActivityPresentation(apple, appleExpected).exchangeRates, null);
  const withLine = structuredClone(apple);
  withLine.cashMovement.exchangeRateEffect = { ...statement.cashMovement.exchangeRateEffect, value: 0 };
  fails(withLine, appleExpected);
});

test("free cash flow takes off additions to property and equipment and nothing else", () => {
  const equipment = linesOf("investing").find(({ id }) => id === "payments-for-property-plant-and-equipment").value;
  const { freeCashFlow } = buildFreeCashFlowPresentation(statement, expected);
  assert.equal(freeCashFlow.amount, total("operating") + equipment);
  assert.match(freeContent.definition, /not one Microsoft publishes/);
  assert.match(freeContent.definitionBoundary, /“Additions to property and equipment\.”/);
  assert.match(freeContent.definitionBoundary, /finance leases[^]*not deducted here/);
});

test("the lesson chain joins one filing only", () => {
  const options = { ...expected, cik };
  const chain = buildCashChain(msft.incomeStatement, msft.cashFlowStatement, options);
  assert.equal(chain.exchangeRateEffect.reportedFact.value, statement.cashMovement.exchangeRateEffect.value);
  assert.equal(chain.cash.freeCashFlow.calculation.exactResult, buildFreeCashFlowPresentation(statement, expected).freeCashFlow.amount);
  assert.equal(chain.cash.activityEvidence.reportedChange.reportedFact.value, statement.cashMovement.netChange.value);

  const income = (edit) => {
    const copy = structuredClone(msft.incomeStatement);
    edit(copy);
    return copy;
  };
  const refused = (value, message) => assert.throws(() => buildCashChain(value, msft.cashFlowStatement, options), message);
  refused(aapl.incomeStatement, /selected company/);
  refused(income((copy) => (copy.statement.accession = "0000000000-00-000000")), /same filing/);
  refused(income((copy) => (copy.statement.lines.find(({ id }) => id === "net-income").value += 1_000_000)), /Net income does not match/);
});

test("Microsoft's lesson text is bound to that filing, covers its rows and types no amounts", () => {
  for (const content of contents) {
    for (const field of ["fiscalYear", "startDate", "endDate", "form", "filedAt", "accession"]) {
      assert.equal(content[field], statement[field], `${content.title} ${field}`);
    }
    assert.equal(content.ticker, "MSFT");
    assert.ok(content.sources[0].url.includes(statement.accession.replaceAll("-", "")));
    const text = JSON.stringify(content);
    assert.doesNotMatch(text, /Apple/);
    assert.doesNotMatch(text, /\$\s?\d|\d+(?:\.\d+)? (?:billion|million)|\d,\d{3}/);
    assert.ok([...text.matchAll(/FY(\d{4})/g)].every(([, year]) => Number(year) === statement.fiscalYear));
  }
  assert.deepEqual(Object.keys(operatingContent.lines), linesOf("operating").map(({ id }) => id));
  assert.deepEqual(Object.keys(activityContent.lines), [
    "cash-generated-by-operating-activities",
    ...linesOf("investing").map(({ id }) => id),
    ...linesOf("financing").map(({ id }) => id),
    "effect-of-exchange-rates",
    "net-change-in-cash",
  ]);
  // It is not called a non-cash group: investment gains are taken out here too.
  assert.equal(operatingContent.groups["net-income-adjustments"].label, "Other adjustments to net income");
  assert.equal(operatingContent.groups["operating-timing-effects"].label, "Changes in operating assets and liabilities");
  assert.equal(activityContent.cashBalanceScope, "Cash and cash equivalents");
});
