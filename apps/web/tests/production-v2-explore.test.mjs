import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const readSource = (relativePath) =>
  readFile(new URL(`../src/${relativePath}`, import.meta.url), "utf8");

const directoryOf = (explore) => explore.slice(explore.indexOf("/* ---------------- /explore"));

test("Explore landing lists every checked company from the runtime registry", async () => {
  const [page, explore] = await Promise.all([
    readSource("app/explore/page.tsx"),
    readSource("components/v3/explore.tsx"),
  ]);
  const directory = directoryOf(explore);

  assert.match(page, /getSupportedCompanies\(\)/);
  assert.match(page, /<V3ExploreDirectory companies=\{companies\} revenue=\{await loadRevenueForAll\(companies\)\} \/>/);
  assert.match(page, /<V3ExploreUnavailable \/>/);
  assert.doesNotMatch(page, /\[(?:[^\]]*?["'](?:AAPL|MSFT|WMT)["'])/);
  assert.match(directory, /companies\.map/);
  assert.match(directory, /Pick a company and read its records\./);
  assert.match(directory, /company\.capabilities\[key\]/);
  assert.match(directory, /not a ranking/);
  // A company without a Revenue record shows "not available", never 0.
  assert.match(directory, /<Num kind="unknown" size="md" source="Revenue" value="Not available yet" \/>/);
});

test("Explore remains outside progress and market-data concerns", async () => {
  const [page, explore] = await Promise.all([
    readSource("app/explore/page.tsx"),
    readSource("components/v3/explore.tsx"),
  ]);
  const combined = `${page}\n${explore}`;

  assert.doesNotMatch(combined, /useLearningProgress|LearningProgressProvider|isHydrated|markExplored/);
  assert.doesNotMatch(combined, /price chart|daily movement|analyst target|BUY|SELL/i);
  // The only mention of a share price says FinPath doesn't show one.
  assert.match(explore, /○ Share price/);
  assert.match(explore, /FinPath has no approved price data/);
  assert.doesNotMatch(combined, /416161000000|331839000000|713163000000/);
});
