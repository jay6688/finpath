import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const readSource = (relativePath) =>
  readFile(new URL(`../src/${relativePath}`, import.meta.url), "utf8");

test("Home presents the question path with real progress and destinations", async () => {
  const home = `${await readSource("components/home/home.tsx")}\n${await readSource("components/home/progress.tsx")}`;
  const navigation = await readSource("components/app-navigation.tsx");
  const styles = await readSource("components/app-shell.module.css");

  assert.match(home, /You finish with your own <span>one-page<\/span> checkup\./);
  assert.match(home, /15 lessons, five questions you can ask about any company</);
  assert.match(home, /of 5 lines printed so far/);
  assert.match(home, /Next up/);
  assert.doesNotMatch(home, /previous concept|next concept|\b[1-7] of 7\b/i);
  assert.doesNotMatch(home, /APPLE FIRST|About 7 minutes|about 5 min/i);
  assert.doesNotMatch(navigation, /News|Tutor|Practice|Progress/);
  assert.match(navigation, /label: "Home"/);
  assert.match(navigation, /label: "Learn"/);
  assert.match(navigation, /label: "Explore"/);
  assert.match(
    styles,
    /\.mobileNavigation\s*\{[^}]*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/,
  );
});

test("Company research keeps provenance and mobile-native exact records", async () => {
  const company = await readSource("components/company/company.tsx");
  const exactRecords = await readSource("components/revenue-exact-records.tsx");

  // V3 Explore: every row carries its SEC source and exact value; sections fold on phones.
  assert.match(company, /<SourceLink href=\{fact\.sourceUrl\}>\{fact\.form\}<\/SourceLink>/);
  assert.match(company, /formatExactUsd\(fact\.value\)/);
  assert.match(company, /<Panel id="ex-rev"/);
  assert.match(company, /\["Revenue", `\/learn\/company-analysis\/revenue\$\{q\}`/);
  assert.match(company, /\["Revenue growth", `\/learn\/company-analysis\/revenue-growth\$\{q\}`/);
  assert.doesNotMatch(company, /LearningUpNext|Understand the number/);
  const panel = await readSource("components/company/panel.tsx");
  assert.match(panel, /matchMedia\("\(max-width: 640px\)"\)/);
  assert.match(exactRecords, /className="mobile-records"/);
  assert.match(exactRecords, /Open SEC filing/);
  assert.match(exactRecords, /fact\.accession/);
});

test("Production data requests require an explicit HTTPS API origin", async () => {
  const apiClient = await readSource("lib/api.ts");

  assert.match(apiClient, /FINPATH_API_BASE_URL is required for a production deployment/);
  assert.match(apiClient, /parsedUrl\.protocol !== "https:"/);
  assert.match(apiClient, /return "http:\/\/127\.0\.0\.1:8000"/);
});
