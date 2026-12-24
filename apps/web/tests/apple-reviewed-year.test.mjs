/* Every Apple lesson must show the same, newest reviewed filing. */

import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";

import { businessModelProfiles } from "../src/content/business-models/index.ts";
import { howItGetsPaid } from "../src/components/v3/business-sentences.ts";
import { buildCapstoneData } from "../src/lib/capstone-data.ts";
import { buildCashActivityPresentation } from "../src/lib/cash-flow-learning.ts";
import {
  buildProfitLedgerPresentation,
  ProfitLearningDataError,
  validateProfitStatementForLesson,
} from "../src/lib/profit-learning.ts";
import { makeCapstoneInputs } from "./capstone-fixture.mjs";

const src = new URL("../src/", import.meta.url);
const files = (await readdir(src, { recursive: true })).map((file) => file.replaceAll("\\", "/"));
const read = (file) => readFile(new URL(file, src), "utf8");

const inputs = makeCapstoneInputs();
const filing = inputs.incomeStatement.statement;
const expected = { fiscalYear: filing.fiscalYear, accession: filing.accession };

test("every Apple lesson file in use is written for the newest reviewed filing", async () => {
  const code = files.filter((file) => /\.tsx?$/.test(file));
  const imported = new Set();
  for (const file of code) {
    for (const [, path] of (await read(file)).matchAll(/"@\/(content\/[^"]*lessons\/aapl-[^"]*-fy\d{4}\.json)"/g)) imported.add(path);
    // Lessons 6-8 pick their text by company in content/cash-flow-lessons/index.ts.
    for (const [, name] of (await read(file)).matchAll(/"\.\/(aapl-[^"]*-fy\d{4}\.json)"/g)) {
      imported.add(`${file.slice(0, file.lastIndexOf("/"))}/${name}`);
    }
  }
  assert.equal(imported.size, 5);
  for (const path of imported) {
    const content = JSON.parse(await read(path));
    for (const field of ["fiscalYear", "startDate", "endDate", "form", "filedAt", "accession"]) {
      assert.equal(content[field], filing[field], `${path} ${field}`);
    }
    const years = [...JSON.stringify(content).matchAll(/FY(\d{4})/g)].map(([, year]) => Number(year));
    assert.ok(years.every((year) => year === filing.fiscalYear), `${path} mentions another year`);
    const document = content.sources[0].url;
    assert.ok(document.includes(filing.accession.replaceAll("-", "")), `${path} links another filing`);
  }
});

test("the business model, the checkup and the three statements use that same filing", () => {
  const apple = businessModelProfiles.find((profile) => profile.company.ticker === "AAPL");
  assert.equal(apple.filing.accession, filing.accession);
  assert.ok(apple.evidence.every((item) => item.accession === filing.accession && item.fiscalYear === filing.fiscalYear));

  // The plain sentence is bound to a filing; unbound, the page would fall back to the summary.
  assert.match(howItGetsPaid(apple), /^Apple gets paid when/);

  const capstone = buildCapstoneData(inputs);
  assert.equal(capstone.filing.accession, filing.accession);
  for (const connection of capstone.connections) {
    for (const [, year] of connection.boundary.matchAll(/FY(\d{4})/g)) assert.equal(Number(year), filing.fiscalYear);
  }
});

test("no page or component has a typed-in fiscal year for Apple", async () => {
  // The FY2023 card on the Revenue history page is about that one year on purpose.
  const historical = "components/revenue-history-context.tsx";
  for (const file of files.filter((name) => /^(app|components|lib)\/.*\.tsx?$/.test(name) && name !== historical)) {
    const code = (await read(file)).replace(/\/\*[^]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    assert.doesNotMatch(code, /Apple[^\n]{0,60}FY20\d\d|FY20\d\d[^\n]{0,60}Apple/, file);
  }
});

test("Investing is a net outflow and the three activities still reach the reported change", () => {
  const { statement } = inputs.cashFlowStatement;
  const presentation = buildCashActivityPresentation(statement, expected);
  const investing = presentation.activities.find((activity) => activity.id === "investing");
  assert.ok(investing.amount < 0);
  assert.equal(investing.direction, "outflow");
  assert.equal(
    presentation.activities.reduce((sum, activity) => sum + activity.amount, 0),
    statement.cashMovement.netChange.value,
  );
});

test("Apple reported no new term debt: shown as an explicit zero, not as missing or as an inflow", () => {
  const presentation = buildCashActivityPresentation(inputs.cashFlowStatement.statement, expected);
  const issuance = presentation.activities
    .flatMap((activity) => activity.lines)
    .find((line) => line.id === "term-debt-issuance-net");
  assert.equal(issuance.amount, 0);
  assert.equal(issuance.direction, "none");
});

test("positive Other income keeps every block at its true length, so they run past 100%", async () => {
  const model = buildProfitLedgerPresentation(filing);
  const revenue = model.revenue.reportedAmount;
  const blocks = model.composition.filter((line) => line.geometryKind === "filled");
  const other = model.composition.find((line) => line.geometryKind === "locator");
  assert.equal(other.reportedSign, "positive");
  assert.equal(
    blocks.reduce((sum, line) => sum + line.reportedAmount, 0),
    revenue + other.reportedAmount,
  );

  const [ledger, styles] = await Promise.all([
    read("components/quantitative-ledger.tsx"),
    read("components/quantitative-ledger.module.css"),
  ]);
  assert.equal((ledger.match(/data-sign=\{line\.reportedSign\}/g) ?? []).length, 2);
  assert.match(styles, /\.locatorSpace\[data-sign="positive"\]\s*\{\s*width:\s*0;/);
  assert.match(styles, /\.markerTarget\[data-sign="positive"\] \.markerRule::before\s*\{\s*content:\s*"\+"/);
});

test("the Profit lesson text says the sign the filing has, and a different sign fails closed", async () => {
  const content = JSON.parse(await read("content/profit-lessons/aapl-profit-fy2026.json"));
  assert.match(content.lines["other-income-expense-net"].helper, /positive in FY2026/);
  assert.match(content.ledger.transformations["other-income-expense-net"].explanation, /positive in FY2026[^]*raises Operating Income/);
  assert.match(content.ledger.scaleNote, /past 100%: that extra comes from Other income/);

  assert.doesNotThrow(() => validateProfitStatementForLesson(filing, expected));
  const flipped = structuredClone(filing);
  const line = (id) => flipped.lines.find((candidate) => candidate.id === id);
  const change = 2 * line("other-income-expense-net").value;
  for (const id of ["other-income-expense-net", "income-before-income-taxes", "net-income"]) line(id).value -= change;
  // The arithmetic still adds up; only the reviewed sign is different.
  assert.doesNotThrow(() => buildProfitLedgerPresentation(flipped));
  assert.throws(() => validateProfitStatementForLesson(flipped, expected), ProfitLearningDataError);
});
