import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  calculateEducationalPe,
  parseReportedPositiveEps,
} from "../src/lib/pe-ratio-learning.ts";
import {
  createDefaultLearningProgress,
  deriveCurrentConcept,
  deriveHomeRecommendation,
  markConceptsExplored,
} from "../src/lib/learning-progress.ts";
import { getAdjacentLessons, getLesson, lessonCatalog } from "../src/lib/lesson-catalog.ts";

const readSource = (relativePath) =>
  readFile(new URL(`../src/${relativePath}`, import.meta.url), "utf8");

test("annual Diluted EPS parser accepts positive two-decimal reported values only", () => {
  assert.deepEqual(parseReportedPositiveEps("7.46"), { normalized: "7.46", cents: 746n });
  assert.deepEqual(parseReportedPositiveEps("17.95"), { normalized: "17.95", cents: 1795n });
  assert.deepEqual(parseReportedPositiveEps("2.73"), { normalized: "2.73", cents: 273n });
  for (const value of ["", "5", "5.0", "5.000", "NaN", "Infinity", "1e2"]) {
    assert.throws(() => parseReportedPositiveEps(value));
  }
  assert.throws(() => parseReportedPositiveEps("0.00"), /undefined/i);
  assert.throws(() => parseReportedPositiveEps("-1.00"), /negative[^]*conventional positive P\/E/is);
});

test("educational P/E uses exact BigInt cents and positive half-up rounding", () => {
  const cases = [
    ["100.00", "7.46", "13.40×"],
    ["100.00", "17.95", "5.57×"],
    ["100.00", "2.73", "36.63×"],
    ["100.00", "5.00", "20.00×"],
    ["25.00", "2.00", "12.50×"],
    ["1.00", "8.00", "0.13×"],
  ];
  for (const [price, eps, displayRatio] of cases) {
    assert.equal(calculateEducationalPe(price, eps).displayRatio, displayRatio);
  }
  assert.deepEqual(calculateEducationalPe("100.00", "7.46"), {
    priceCents: 10_000n,
    epsCents: 746n,
    roundedHundredths: 1_340n,
    normalizedPrice: "100.00",
    normalizedEps: "7.46",
    displayRatio: "13.40×",
  });
});

test("P/E is lesson 14 in V3, follows Market Cap and continues to the Capstone", () => {
  const lesson = getLesson("pe-ratio");
  assert.equal(lesson.number, 14);
  assert.equal(lesson.href, "/learn/company-analysis/pe-ratio");
  assert.equal(lessonCatalog.length, 15);
  assert.equal(getAdjacentLessons("market-cap").next?.id, "pe-ratio");
  assert.equal(getAdjacentLessons("pe-ratio").previous?.id, "market-cap");
  assert.equal(getAdjacentLessons("pe-ratio").next?.id, "capstone");

  let progress = createDefaultLearningProgress();
  for (const existing of lessonCatalog.slice(0, 13)) {
    progress = markConceptsExplored(progress, [existing.id]);
  }
  assert.equal(progress.version, 1);
  assert.equal(deriveCurrentConcept(progress), "pe-ratio");
  progress = markConceptsExplored(progress, ["pe-ratio"]);
  assert.equal(deriveCurrentConcept(progress), "capstone");
  assert.equal(deriveHomeRecommendation(progress).conceptId, "capstone");
  assert.equal(deriveHomeRecommendation(progress).action, "Continue");
});

test("Lesson 13 source preserves annual Diluted EPS, educational-price, and valuation boundaries", async () => {
  const [page, lesson, evidence, navigation, explore] = await Promise.all([
    readSource("app/learn/company-analysis/pe-ratio/page.tsx"),
    readSource("components/pe-ratio-learning.tsx"),
    readSource("components/eps-evidence-inspector.tsx"),
    readSource("lib/lesson-catalog.ts"),
    readSource("app/explore/page.tsx"),
  ]);
  const [loader, v3Lesson, labs] = await Promise.all([
    readSource("lib/v3-data-c.ts"),
    readSource("components/lessons/lesson-per-share.tsx"),
    readSource("components/lessons/price-practice.tsx"),
  ]);
  const lab = labs.slice(labs.indexOf("export function PePractice"));
  const production = `${page}\n${lesson}\n${loader}\n${lab}`;

  assert.match(page, /loadPerShareLesson\(\(await searchParams\)\.company, "pe"\)/);
  assert.match(loader, /company\.capabilities\.earningsPerShare/);
  assert.match(loader, /getCompanyEarningsPerShare/);
  assert.match(loader, /validatePeRatioResponse/);
  assert.match(v3Lesson, /<PePractice\s+key=/);
  // Every ratio, typed or on the ladder, comes from the one domain function; no price means no ratio.
  assert.equal((lab.match(/calculateEducationalPe\(value, eps\)/g) ?? []).length, 2);
  assert.match(lab, /const eps = statement\.dilutedEps\.value;/);
  assert.match(lab, /ladderPrices\.flatMap/);
  assert.match(lab, /<DoneStep id="pe-ratio" ready=\{Boolean\(result\)\}/);
  assert.match(lab, /Choose a price to write this sentence\./);
  assert.match(lesson, /useState\(""\)/);
  assert.match(lesson, /annual Diluted EPS/i);
  assert.match(lesson, /This P\/E uses the price you chose and the diluted EPS the company reported/i);
  assert.match(lesson, /price you chose[^]*diluted EPS the company reported/is);
  assert.match(lesson, /isn’t a current, trailing-twelve-month or forward P\/E/i);
  assert.match(lesson, /does not mean[^]*payback/i);
  assert.match(lesson, /price doubles[^]*P\/E doubles/is);
  assert.match(lesson, /markExplored\(\["pe-ratio"\]\)/);
  assert.match(lesson, /setCalculation\(null\)[^]*setFinished\(false\)/s);
  assert.match(lesson, /Investor\.gov/);
  assert.match(lesson, /FINRA/);
  assert.match(evidence, /basis === "basic"[^]*statement\.dilutedEps/is);
  assert.match(navigation, /"pe-ratio"/);
  assert.doesNotMatch(production, /Marketstack|MARKETSTACK_ACCESS_KEY|MarketPriceSnapshot|MarketCapSnapshot/);
  assert.doesNotMatch(production, /\/market-data|\/market-price/);
  assert.doesNotMatch(production, /parseFloat|Number\([^)]*\)\s*\//);
  assert.doesNotMatch(production, /buy|sell|undervalued|overvalued|cheap stock|expensive stock/i);
  assert.doesNotMatch(explore, /P\/E[^]*\d|Price.Earnings[^]*\d/i);
});

test("Production P/E is a provenance-explicit ratio lens with honest denominator states", async () => {
  const [lesson, styles, model] = await Promise.all([
    readSource("components/pe-ratio-learning.tsx"),
    readSource("components/pe-ratio-learning.module.css"),
    readSource("lib/pe-ratio-learning.ts"),
  ]);

  assert.match(lesson, /Learner input \/ hypothetical/);
  assert.match(lesson, /Reported \/ reviewed/);
  assert.match(lesson, /FinPath-derived scenario/);
  assert.match(lesson, /Price per share[^]*÷[^]*Annual Diluted EPS[^]*Hypothetical P\/E/is);
  assert.match(lesson, /isn’t reported by the company/i);
  assert.match(lesson, /not automatically expensive[^]*not automatically cheap/is);
  assert.match(lesson, /isn’t saved[^]*refreshing/i);
  assert.match(lesson, /markExplored\(\["pe-ratio"\]\)/);
  assert.doesNotMatch(lesson, /calculate\([^)]*\)[^}]*markExplored/s);
  assert.match(model, /P\/E is undefined when annual Diluted EPS is zero/);
  assert.match(model, /negative[^]*conventional positive P\/E/is);
  assert.match(styles, /grid-template-rows:\s*auto auto auto/);
  assert.doesNotMatch(`${lesson}\n${styles}`, /buy|sell|fair value|undervalued|overvalued/i);
});

test("React lesson source contains no hard-coded company EPS fallback", async () => {
  const sources = await Promise.all([
    readSource("components/pe-ratio-learning.tsx"),
    readSource("app/learn/company-analysis/pe-ratio/page.tsx"),
  ]);
  assert.doesNotMatch(sources.join("\n"), /7\.46|17\.95|2\.73/);
});
