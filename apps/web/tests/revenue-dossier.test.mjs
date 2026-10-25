import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  moveRevenueSelection,
  selectRevenueRecord,
} from "../src/lib/revenue-dossier.ts";
import { buildReportedEvidence } from "../src/lib/evidence.ts";

const readSource = (relativePath) =>
  readFile(new URL(`../src/${relativePath}`, import.meta.url), "utf8");

const records = [
  {
    fact: {
      fiscalYear: 2023,
      value: 100,
      endDate: "2023-09-30",
      accession: "0000000000-23-000001",
    },
    valueRole: "reported",
    evidence: { sourceCapability: { filingLink: "available" } },
  },
  {
    fact: {
      fiscalYear: 2024,
      value: 120,
      endDate: "2024-09-28",
      accession: "0000000000-24-000002",
    },
    valueRole: "reported",
    evidence: null,
  },
];

test("period selection returns one intact Revenue record", () => {
  const selected = selectRevenueRecord(records, 2023);

  assert.equal(selected.fact.value, 100);
  assert.equal(selected.fact.endDate, "2023-09-30");
  assert.equal(selected.fact.accession, "0000000000-23-000001");
  assert.equal(selected.valueRole, "reported");
  assert.equal(selected.evidence?.sourceCapability.filingLink, "available");
  assert.throws(() => selectRevenueRecord(records, 2022), /not available/i);
});

test("keyboard period movement follows the native radio sequence", () => {
  assert.equal(moveRevenueSelection(records, 2023, 1), 2024);
  assert.equal(moveRevenueSelection(records, 2024, -1), 2023);
  assert.equal(moveRevenueSelection(records, 2024, 1), 2023);
});

test("reviewed Revenue records bind every annual value to its own evidence", async () => {
  const data = await readSource("lib/company-revenue-data.ts");

  assert.match(data, /overview\.series\.map/);
  assert.match(data, /valueRole:\s*"reported"/);
  assert.match(data, /buildReportedEvidence/);
  assert.match(data, /fact,/);
  assert.doesNotMatch(data, /416161000000|fallbackRevenue|hardcoded/i);
});

test("reviewed FY2025 presentation is isolated from historical comparative records", () => {
  const company = {
    ticker: "AAPL",
    name: "Apple Inc.",
    cik: "0000320193",
  };
  const reviewedPresentation = {
    binding: {
      fiscalYear: 2025,
      reportingContext: {
        kind: "duration",
        startDate: "2024-09-29",
        endDate: "2025-09-27",
      },
      form: "10-K",
      filedAt: "2025-10-31",
      accession: "0000320193-25-000079",
    },
    statementName: "Consolidated Statements of Operations",
    reportedLabel: "Total net sales",
    taxonomyTag: "RevenueFromContractWithCustomerExcludingAssessedTax",
    contextLines: [],
  };
  const shared = {
    metric: { id: "revenue", label: "Revenue" },
    company,
    currency: "USD",
    taxonomyTag: "RevenueFromContractWithCustomerExcludingAssessedTax",
    dataStatus: { state: "cached", retrievedAt: "2026-10-01T01:50:06Z" },
    reviewedPresentation,
  };
  const historical = buildReportedEvidence({
    ...shared,
    fact: {
      fiscalYear: 2023,
      startDate: "2022-09-25",
      endDate: "2023-09-30",
      value: 383_285_000_000,
      form: "10-K",
      filedAt: "2025-10-31",
      accession: "0000320193-25-000079",
      sourceUrl:
        "https://www.sec.gov/Archives/edgar/data/320193/000032019325000079/0000320193-25-000079-index.htm",
    },
  });
  const current = buildReportedEvidence({
    ...shared,
    fact: {
      fiscalYear: 2025,
      startDate: "2024-09-29",
      endDate: "2025-09-27",
      value: 416_161_000_000,
      form: "10-K",
      filedAt: "2025-10-31",
      accession: "0000320193-25-000079",
      sourceUrl:
        "https://www.sec.gov/Archives/edgar/data/320193/000032019325000079/0000320193-25-000079-index.htm",
    },
  });

  assert.equal(historical.reviewedPresentation, undefined);
  assert.equal(historical.reportedFact.fiscalYear, 2023);
  assert.equal(historical.filing.fiscalYear, 2023);
  assert.equal(historical.filing.filedAt, "2025-10-31");
  assert.equal(historical.filing.accession, "0000320193-25-000079");
  assert.equal(current.reviewedPresentation, reviewedPresentation);
});

test("Passport separates the selected reporting period from its supporting filing", async () => {
  const passport = await readSource("components/number-passport.tsx");

  assert.match(passport, /Selected reporting period/);
  assert.match(passport, /Source filing/);
  assert.match(passport, /Open supporting SEC filing/);
  assert.match(passport, /comparative data in a later filing/i);
  assert.doesNotMatch(
    passport,
    /Open FY\{fact\.fiscalYear\} official SEC filing/,
  );
});

test("V3 Explore gives every reviewed company the same page, gated by its own capabilities", async () => {
  const [companyPage, exploreData, explore] = await Promise.all([
    readSource("app/company/[ticker]/page.tsx"),
    readSource("lib/v3-explore.ts"),
    readSource("components/v3/explore.tsx"),
  ]);

  assert.match(companyPage, /<V3Explore data=\{data\} \/>/);
  assert.doesNotMatch(companyPage, /isApple|LegacyCompanyResearch/);
  assert.match(exploreData, /getCompanyRevenueData\(company\)/);
  assert.match(exploreData, /can\.incomeStatement \? loadIncome/);
  assert.match(exploreData, /can\.balanceSheet \? loadPosition/);
  assert.match(exploreData, /if \(!company\.capabilities\.cashFlow\) return missing/);
  // The cash flow view is bound to Apple's reviewed filing; anyone else fails closed.
  assert.match(exploreData, /company\.ticker !== "AAPL"[\s\S]*state: "unavailable"/);
  // Per-share records must belong to the company on the page.
  assert.match(exploreData, /perShare\?\.selected\?\.ticker === company\.ticker/);
  assert.match(explore, /○ \{state\.message\}/);
  assert.doesNotMatch(`${companyPage}\n${explore}`, /Apple logo|Microsoft logo|Walmart logo/i);
});

test("Apple Revenue is one accessible Object to Trace to Passport dossier", async () => {
  const [dossier, selector, passport, styles] = await Promise.all([
    readSource("components/metric-dossier.tsx"),
    readSource("components/period-selector.tsx"),
    readSource("components/number-passport.tsx"),
    readSource("components/metric-dossier.module.css"),
  ]);

  assert.match(dossier, /money Apple reported from customers before costs and expenses/i);
  assert.match(dossier, /selectRevenueRecord/);
  assert.match(dossier, /aria-live="polite"/);
  assert.match(dossier, /<PeriodSelector/);
  assert.match(dossier, /<NumberPassport/);
  assert.match(dossier, /href=\{`\/learn\/company-analysis\/revenue\?company=\$\{company\.slug\}`\}/);
  assert.doesNotMatch(dossier, /Number[\s\S]*Trend[\s\S]*Evidence/);

  assert.match(selector, /<fieldset/);
  assert.match(selector, /<legend/);
  assert.match(selector, /type="radio"/);
  assert.match(selector, /checked=\{/);
  assert.match(selector, /onKeyDown/);
  assert.match(selector, /moveRevenueSelection/);
  assert.match(selector, /Scale: USD billions/);
  assert.match(selector, /baseline \$0B/i);

  assert.match(passport, /<details/);
  assert.match(passport, /<summary/);
  assert.match(passport, /Close record/);
  assert.match(passport, /Value role/);
  assert.match(passport, /Reported/);
  assert.match(passport, /Evidence availability/);
  assert.match(passport, /supporting SEC filing/i);
  assert.doesNotMatch(passport, /Source location/);

  assert.match(selector, /Math\.max\(\.\.\.records\.map/);
  assert.match(selector, /\(fact\.value \/ maximum\) \* 100/);
  const barRule = styles.match(/\.barTrack i \{([\s\S]*?)\}/)?.[1] ?? "";
  assert.match(barRule, /height:\s*var\(--bar-height\)/);
  assert.doesNotMatch(barRule, /min-(?:block-size|height)/);

  assert.match(styles, /@media \(min-width: 48rem\)/);
  assert.match(styles, /@media \(min-width: 75rem\)/);
  assert.match(styles, /prefers-reduced-motion: reduce/);
});

test("Revenue dossier remains outside progress and market-data concerns", async () => {
  const sources = await Promise.all([
    readSource("components/company-research-workspace.tsx"),
    readSource("components/metric-dossier.tsx"),
    readSource("components/number-passport.tsx"),
    readSource("lib/company-revenue-data.ts"),
  ]);
  const combined = sources.join("\n");

  assert.doesNotMatch(combined, /useLearningProgress|LearningProgressProvider|isHydrated/);
  assert.doesNotMatch(combined, /share price|price chart|daily movement|analyst target|BUY|SELL/i);
  assert.doesNotMatch(combined, /416161000000|fallbackRevenue|hardcoded/i);
});
