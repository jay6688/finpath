import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const readSource = (relativePath) =>
  readFile(new URL(`../src/${relativePath}`, import.meta.url), "utf8");

test("Home presents the V3 question path with real progress and destinations", async () => {
  const home = `${await readSource("components/v3/home.tsx")}\n${await readSource("components/v3/progress.tsx")}`;
  const navigation = await readSource("components/app-navigation.tsx");
  const styles = await readSource("components/app-shell.module.css");

  assert.match(home, /Where you’ll end up/);
  assert.match(home, /A five-line checkup of Apple, written by you\./);
  assert.match(home, /Every lesson is a question you’d actually ask\./);
  assert.match(home, /lines filled in so far/);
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
  const company = await readSource("app/company/[ticker]/page.tsx");
  const snapshot = await readSource("components/revenue-metric-snapshot.tsx");
  const exactRecords = await readSource("components/revenue-exact-records.tsx");

  assert.match(company, /Company research/);
  assert.match(company, /Learn Revenue/);
  assert.match(company, /Learn Revenue Growth/);
  assert.doesNotMatch(company, /LearningUpNext|Understand the number/);
  assert.match(snapshot, /SEC \{latest\.form\}/);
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
