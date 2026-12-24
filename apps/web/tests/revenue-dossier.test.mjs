import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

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

test("V3 Explore gives every reviewed company the same page, gated by its own capabilities", async () => {
  const [companyPage, exploreData, explore] = await Promise.all([
    readSource("app/company/[ticker]/page.tsx"),
    readSource("lib/v3-explore.ts"),
    readSource("components/company/company.tsx"),
  ]);

  assert.match(companyPage, /<CompanyPage data=\{data\} \/>/);
  assert.doesNotMatch(companyPage, /isApple|LegacyCompanyResearch/);
  assert.match(exploreData, /getCompanyRevenueData\(company\)/);
  assert.match(exploreData, /can\.incomeStatement \? loadIncome/);
  assert.match(exploreData, /can\.balanceSheet \? loadPosition/);
  assert.match(exploreData, /can\.cashFlow \? loadCashChain\(company\) : Promise\.resolve\(missing\("cash flow statement"\)\)/);
  // Any company other than Apple needs its own reviewed text and both statements from one filing.
  const cashData = await readSource("lib/v3-data-b.ts");
  assert.match(cashData, /if \(!company\.capabilities\.cashFlow\) \{\s*return \{ state: "unavailable"/);
  assert.match(cashData, /buildCashChain\(income\.statement, cashFlow, \{\s*ticker: company\.ticker/);
  // Per-share records must belong to the company on the page.
  assert.match(exploreData, /perShare\?\.selected\?\.ticker === company\.ticker/);
  assert.match(explore, /○ \{state\.message\}/);
  assert.doesNotMatch(`${companyPage}\n${explore}`, /Apple logo|Microsoft logo|Walmart logo/i);
});

