import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { resolveCompanyQuery } from "../src/lib/company-selection.ts";

const readSource = (relativePath) =>
  readFile(new URL(`../src/${relativePath}`, import.meta.url), "utf8");

const companies = [
  { slug: "aapl", ticker: "AAPL", name: "Apple Inc." },
  { slug: "msft", ticker: "MSFT", name: "Microsoft Corporation" },
  { slug: "wmt", ticker: "WMT", name: "Walmart Inc." },
];

test("company query selection is durable and invalid values fall back safely", () => {
  assert.equal(resolveCompanyQuery("msft", companies).ticker, "MSFT");
  assert.equal(resolveCompanyQuery("WMT", companies).ticker, "WMT");
  assert.equal(resolveCompanyQuery(undefined, companies).ticker, "AAPL");
  assert.equal(resolveCompanyQuery(["msft", "wmt"], companies).ticker, "AAPL");
  assert.equal(resolveCompanyQuery("nvda", companies).ticker, "AAPL");
});

test("Explore and company research are one reusable registry-backed architecture", async () => {
  const [explore, directory, companyPage, api, navigation] = await Promise.all([
    readSource("app/explore/page.tsx"),
    readSource("components/company/company.tsx"),
    readSource("app/company/[ticker]/page.tsx"),
    readSource("lib/api.ts"),
    readSource("components/app-navigation.tsx"),
  ]);

  assert.match(explore, /getSupportedCompanies/);
  assert.match(directory, /Pick a company and read its records\./);
  assert.match(directory, /companies\.map/);
  const [exploreData, exploreView] = await Promise.all([readSource("lib/v3-explore.ts"), readSource("components/company/company.tsx")]);
  assert.match(companyPage, /loadExplore\(ticker\)/);
  assert.match(exploreData, /getCompanyRevenueData\(company\)/);
  assert.match(exploreView, /What FinPath has checked, by company/);
  assert.match(exploreView, /companies\.map/);
  assert.match(api, /\/v1\/companies`/);
  assert.match(navigation, /href: "\/explore"/);
  assert.match(navigation, /pathname === "\/explore"/);
  assert.match(navigation, /pathname\.startsWith\("\/company\/"\)/);
});

test("company research fails closed when the company registry is unreachable", async () => {
  const [companyPage, exploreData] = await Promise.all([
    readSource("app/company/[ticker]/page.tsx"),
    readSource("lib/v3-explore.ts"),
  ]);

  assert.match(exploreData, /try\s*{[\s\S]*getSupportedCompanies[\s\S]*registry-unavailable/);
  assert.match(companyPage, /data\.state === "registry-unavailable"/);
  assert.match(companyPage, /<ResearchUnavailable>/);
  assert.match(await readSource("components/company/company.tsx"), /export function ResearchUnavailable[^]*Company research is temporarily unavailable/);
  assert.match(companyPage, /No financial values\s+are shown/);
});

test("multi-company lessons use URL-backed company selection without forking progress", async () => {
  const [revenuePage, growthPage, balanceSheetPage, cashDebtPage, selector, progress] = await Promise.all([
    readSource("app/learn/company-analysis/revenue/page.tsx"),
    readSource("app/learn/company-analysis/revenue-growth/page.tsx"),
    readSource("app/learn/company-analysis/balance-sheet/page.tsx"),
    readSource("app/learn/company-analysis/cash-and-debt/page.tsx"),
    readSource("components/paper/company-choice.tsx"),
    readSource("lib/learning-progress.ts"),
  ]);

  for (const page of [revenuePage, growthPage, balanceSheetPage, cashDebtPage]) {
    assert.match(page, /searchParams/);
    assert.match(page, /company/);
    assert.doesNotMatch(page, /getAppleRevenueData/);
  }
  // Pages switch company by URL link.
  for (const file of ["lesson-revenue", "lesson-position"]) {
    const v3Lesson = await readSource(`components/lessons/${file}.tsx`);
    assert.match(v3Lesson, /<CompanySwitch companies=/);
  }
  // Switching company is a link to the same lesson with a new ?company=.
  assert.match(selector, /export function CompanySwitch\([^]*<Link[^]*href=\{`\$\{href\}\?company=\$\{company\.slug\}`\}/);
  assert.doesNotMatch(progress, /selectedCompany|companyTicker|AAPL|MSFT|WMT/);
});

test("company-specific financial values are not hard-coded in React source", async () => {
  const sources = await Promise.all([
    readSource("app/explore/page.tsx"),
    readSource("app/company/[ticker]/page.tsx"),
    readSource("components/paper/below.tsx"),
    readSource("lib/company-revenue-data.ts"),
  ]);

  for (const source of sources) {
    assert.doesNotMatch(source, /416161000000|331839000000|713163000000/);
  }
});

test("non-Apple Revenue examples do not present Apple-only teaching sources", async () => {
  const evidence = await readSource("components/evidence-inspector.tsx");

  assert.doesNotMatch(evidence, /reviewed Apple statement presentation is unavailable/);
});
