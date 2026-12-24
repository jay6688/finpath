import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  buildRevenueOriginTrace,
  businessModelProfiles,
  getBusinessModelProfile,
  validateBusinessModelProfiles,
} from "../src/content/business-models/index.ts";
import {
  createDefaultLearningProgress,
  deriveCurrentConcept,
  deriveHomeRecommendation,
  markConceptsExplored,
  normalizeLearningProgress,
} from "../src/lib/learning-progress.ts";
import { getAdjacentLessons, getLesson, lessonCatalog } from "../src/lib/lesson-catalog.ts";

const readSource = (relativePath) =>
  readFile(new URL(`../src/${relativePath}`, import.meta.url), "utf8");

const expectedProfiles = {
  AAPL: {
    slug: "aapl",
    name: "Apple Inc.",
    cik: "0000320193",
    fiscalYear: 2026,
    filedAt: "2026-11-03",
    accession: "0000320193-26-000026",
    sourceUrl:
      "https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/0000320193-26-000026-index.htm",
    reviewedAt: "2026-12-23",
  },
  MSFT: {
    slug: "msft",
    name: "Microsoft Corporation",
    cik: "0000789019",
    fiscalYear: 2026,
    filedAt: "2026-07-29",
    accession: "0001193125-26-323660",
    sourceUrl:
      "https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/0001193125-26-323660-index.htm",
    reviewedAt: "2026-09-26",
  },
  WMT: {
    slug: "wmt",
    name: "Walmart Inc.",
    cik: "0000104169",
    fiscalYear: 2026,
    filedAt: "2026-03-13",
    accession: "0000104169-26-000055",
    sourceUrl:
      "https://www.sec.gov/Archives/edgar/data/104169/000010416926000055/0000104169-26-000055-index.htm",
    reviewedAt: "2026-09-26",
  },
};

test("three reviewed profiles preserve exact filing identity and narrative evidence boundaries", () => {
  assert.equal(businessModelProfiles.length, 3);
  assert.deepEqual(
    businessModelProfiles.map((profile) => profile.company.ticker),
    ["AAPL", "MSFT", "WMT"],
  );

  for (const profile of businessModelProfiles) {
    const expected = expectedProfiles[profile.company.ticker];
    assert.ok(expected);
    assert.deepEqual(profile.company, {
      slug: expected.slug,
      ticker: profile.company.ticker,
      name: expected.name,
      cik: expected.cik,
    });
    assert.deepEqual(profile.filing, {
      fiscalYear: expected.fiscalYear,
      form: "10-K",
      filedAt: expected.filedAt,
      accession: expected.accession,
      sourceUrl: expected.sourceUrl,
      primarySection: "Item 1 · Business",
      reviewedAt: expected.reviewedAt,
    });
    assert.ok(profile.summary.length > 0);
    assert.ok(profile.offerings.length > 0);
    assert.ok(profile.customersOrUsers.length > 0);
    assert.ok(profile.moneyPaths.length > 0);
    assert.ok(profile.businessStructure.groups.length > 0);
    assert.ok(profile.boundaries.length > 0);
    assert.ok(profile.evidence.length > 0);

    for (const evidence of profile.evidence) {
      assert.equal(evidence.sourceType, "SEC filing narrative");
      assert.equal(evidence.company.ticker, profile.company.ticker);
      assert.equal(evidence.company.cik, profile.company.cik);
      assert.equal(evidence.fiscalYear, profile.filing.fiscalYear);
      assert.equal(evidence.form, "10-K");
      assert.equal(evidence.filedAt, profile.filing.filedAt);
      assert.equal(evidence.accession, profile.filing.accession);
      assert.equal(evidence.sourceUrl, expected.sourceUrl);
      assert.match(evidence.section, /Item 1 · Business|Item 8 · Note 1 · Revenue Recognition/);
      assert.ok(evidence.topic.length > 0);
      assert.ok(evidence.paraphrasedFinding.length > 0);
      assert.ok(evidence.paraphrasedFinding.length < 260);
    }
  }

  assert.doesNotMatch(
    JSON.stringify(businessModelProfiles),
    /taxonomyTag|taxonomyNamespace|xbrl/i,
  );
});

test("profiles are company-specific and arbitrary tickers fail instead of borrowing another profile", () => {
  const apple = getBusinessModelProfile("aapl");
  const microsoft = getBusinessModelProfile("MSFT");
  const walmart = getBusinessModelProfile("wmt");

  assert.equal(apple.company.ticker, "AAPL");
  assert.equal(microsoft.company.ticker, "MSFT");
  assert.equal(walmart.company.ticker, "WMT");
  assert.notDeepEqual(apple.offerings, microsoft.offerings);
  assert.notDeepEqual(microsoft.moneyPaths, walmart.moneyPaths);
  assert.doesNotMatch(JSON.stringify(microsoft), /Apple Inc\.|iPhone|Walmart Inc\./);
  assert.doesNotMatch(JSON.stringify(walmart), /Microsoft Corporation|Microsoft 365|iPhone/);
  assert.throws(() => getBusinessModelProfile("NVDA"), /reviewed Business Model profile/i);
});

test("every reviewed profile produces an evidence-bound, non-quantitative Revenue Origin Trace", () => {
  for (const profile of businessModelProfiles) {
    const trace = buildRevenueOriginTrace(profile);

    assert.equal(trace.company.ticker, profile.company.ticker);
    assert.equal(trace.destination, "Revenue");
    assert.equal(trace.pathWeight, "equal-semantic-weight");
    assert.equal(trace.paths.length, profile.moneyPaths.length);

    for (const path of trace.paths) {
      assert.ok(path.offering.length > 0);
      assert.ok(path.counterparty.length > 0);
      assert.ok(path.exchange.length > 0);
      assert.equal(path.destination, "Revenue");
      assert.equal(path.contribution, "not-reviewed");
      assert.ok(path.evidenceIds.length > 0);
      assert.ok(
        path.evidenceIds.every((id) =>
          profile.evidence.some((evidence) => evidence.id === id),
        ),
      );
      assert.doesNotMatch(
        JSON.stringify(path),
        /percentage|percent|share|width|magnitude|contributionValue/i,
      );
    }
  }
});

test("malformed reviewed narrative content is rejected during validation", () => {
  const valid = structuredClone(businessModelProfiles);
  assert.doesNotThrow(() => validateBusinessModelProfiles(valid));

  const cases = [
    (profiles) => { profiles[0].summary = ""; },
    (profiles) => { profiles[0].offerings = []; },
    (profiles) => { profiles[1].moneyPaths = []; },
    (profiles) => { profiles[2].evidence[0].company.ticker = "AAPL"; },
    (profiles) => { profiles[0].filing.sourceUrl = "https://example.com/not-sec"; },
    (profiles) => { profiles[0].offerings[0].evidenceIds = ["missing-evidence"]; },
    (profiles) => { profiles[0].evidence[0].taxonomyTag = "FakeNarrativeFact"; },
  ];

  for (const mutate of cases) {
    const malformed = structuredClone(businessModelProfiles);
    mutate(malformed);
    assert.throws(() => validateBusinessModelProfiles(malformed));
  }
});

test("Business Model is lesson 1 in V3 and continues to Revenue", () => {
  const lesson = getLesson("business-model");
  assert.equal(lesson.number, 1);
  assert.equal(lesson.part, 1);
  assert.equal(lesson.href, "/learn/company-analysis/business-model");
  assert.equal(lessonCatalog.length, 15);
  assert.equal(getAdjacentLessons("business-model").previous, null);
  assert.equal(getAdjacentLessons("business-model").next?.id, "revenue");
  assert.equal(getAdjacentLessons("pe-ratio").next?.id, "capstone");

  const progress = createDefaultLearningProgress();
  assert.equal(progress.version, 1);
  assert.equal(deriveCurrentConcept(progress), "business-model");
  assert.equal(deriveHomeRecommendation(progress).conceptId, "business-model");

  const completed = markConceptsExplored(progress, ["business-model"]);
  assert.equal(deriveCurrentConcept(completed), "revenue");
  assert.equal(deriveHomeRecommendation(completed).conceptId, "revenue");
  assert.equal(deriveHomeRecommendation(completed).action, "Continue");

  const restored = normalizeLearningProgress({
    version: 1,
    exploredConceptIds: lessonCatalog.slice(1, 14).map((item) => item.id),
  });
  // A V2 learner who finished every other lesson is sent back to Business Model.
  assert.equal(deriveCurrentConcept(restored), "business-model");
});

test("Lesson 14 renders every Revenue path, separates reporting structure, and completes only on check submission", async () => {
  const [page, v3Lesson, data, lesson, navigation, api] = await Promise.all([
    readSource("app/learn/company-analysis/business-model/page.tsx"),
    readSource("components/lessons/lesson-business-model.tsx"),
    readSource("lib/v3-data.ts"),
    readSource("components/business-model-learning.tsx"),
    readSource("components/paper/lesson-page.tsx"),
    readSource("lib/api.ts"),
  ]);
  const production = `${page}\n${v3Lesson}\n${lesson}`;

  // V3 page: the company comes from the URL; the V2 lesson body is keyed per filing.
  assert.match(page, /searchParams/);
  assert.match(page, /loadBusinessModel/);
  assert.match(data, /resolveCompanyQuery\(query, companies\)/);
  assert.match(data, /getBusinessModelProfile/);
  assert.match(v3Lesson, /<CompanySwitch companies=\{data\.companies\} selected=\{company\}/);
  assert.match(v3Lesson, /<Practice [^]*<BusinessModelLearning key=/);
  assert.doesNotMatch(lesson, /getSupportedCompanies|getCompanyFacts|FinPathApiError/);
  assert.match(navigation, /"business-model"/);
  assert.match(lesson, /How does this company turn what it offers into Revenue\?/);
  assert.match(lesson, /Reviewed SEC narrative/);
  assert.match(lesson, /trace\.paths\.map/);
  assert.match(lesson, /Offering/);
  assert.match(lesson, /Counterparty/);
  assert.match(lesson, /Exchange/);
  assert.match(lesson, /Reportable segment/);
  assert.match(lesson, /Offering ≠ reportable segment/);
  assert.match(lesson, /Distribution channel ≠ Revenue mechanism/);
  assert.ok(
    businessModelProfiles.some((profile) =>
      /segment[^]*not (?:automatically )?(?:mean )?(?:one )?product/is.test(
        profile.businessStructure.boundary,
      ),
    ),
  );
  assert.match(lesson, /onSubmit/);
  assert.match(lesson, /markExplored\(\["business-model"\]\)/);
  // A low-pressure check: one clear instruction, no score to deny.
  assert.match(lesson, /Choose one and submit\./);
  assert.doesNotMatch(lesson, /\bscore\b/i);
  assert.match(lesson, /You reviewed \{profile\.company\.name/);
  assert.match(lesson, /current Capstone uses Apple/);
  assert.doesNotMatch(lesson, /onChange[^]*markExplored/s);
  assert.doesNotMatch(production, /Math\.max\([^)]*(?:percent|contribution|width)/i);
  assert.doesNotMatch(
    production,
    /buy recommendation|sell recommendation|better business|worse business|guaranteed return/i,
  );
  assert.doesNotMatch(production, /getMarketPrice|MarketCapSnapshot|P\/E calculator/i);
  assert.doesNotMatch(api, /business.model|narrative/i);
});

test("Explore links all reviewed companies to the same company-preserving lesson", async () => {
  const explore = await readSource("components/company/company.tsx");
  assert.match(explore, /\/learn\/company-analysis\/business-model\$\{q\}/);
  assert.match(explore, /How it gets paid/);
});

test("Profit Layers remains covered by Lesson 3 rather than becoming a duplicate lesson", async () => {
  const profitContent = await readFile(
    new URL("../src/content/profit-lessons/aapl-profit-fy2026.json", import.meta.url),
    "utf8",
  );
  const catalog = await readSource("lib/lesson-catalog.ts");

  for (const line of [
    "total-cost-of-sales",
    "gross-margin",
    "total-operating-expenses",
    "operating-income",
    "income-before-income-taxes",
    "income-tax-provision",
    "net-income",
  ]) {
    assert.match(profitContent, new RegExp(line));
  }
  assert.doesNotMatch(catalog, /profit-layers/i);
});
