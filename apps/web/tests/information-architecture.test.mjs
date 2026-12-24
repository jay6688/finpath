import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { getAdjacentLessons } from "../src/lib/lesson-catalog.ts";

const readSource = (relativePath) =>
  readFile(new URL(`../src/${relativePath}`, import.meta.url), "utf8");

const canonicalLessons = [
  ["business-model", "Business Model"],
  ["revenue", "Revenue"],
  ["revenue-growth", "Revenue Growth"],
  ["profit", "Profit / Net Income"],
  ["net-profit-margin", "Net Profit Margin"],
  ["operating-cash-flow", "Operating Cash Flow"],
  ["investing-financing-cash-flow", "Investing & Financing Cash Flow"],
  ["free-cash-flow", "Free Cash Flow"],
  ["balance-sheet", "Balance Sheet"],
  ["cash-and-debt", "Cash & Debt"],
  ["three-statements-connect", "Three Statements Connect"],
  ["eps-and-share-count", "EPS & Share Count"],
  ["market-cap", "Market Cap"],
  ["pe-ratio", "P/E Ratio"],
  ["capstone", "Company Analysis Capstone"],
];

// Lessons rebuilt in the V3 frame so far (stages A and B); the rest keep LessonShell.
const lessonPages = new Map([
  ["business-model", "BusinessModelLesson"],
  ["revenue", "RevenueLesson"],
  ["revenue-growth", "GrowthLesson"],
  ["profit", "ProfitLesson"],
  ["net-profit-margin", "MarginLesson"],
  ["operating-cash-flow", "OperatingCashLesson"],
  ["investing-financing-cash-flow", "ActivityLesson"],
  ["free-cash-flow", "FreeCashLesson"],
  ["balance-sheet", "BalanceSheetLesson"],
  ["cash-and-debt", "CashDebtLesson"],
  ["three-statements-connect", "ThreeStatementsLesson"],
  ["eps-and-share-count", "EpsLesson"],
  ["market-cap", "MarketCapLesson"],
  ["pe-ratio", "PeLesson"],
  ["capstone", "CheckupLesson"],
]);

test("all fifteen concepts have canonical Learn pages with learning identity", async () => {
  const catalog = await readSource("lib/lesson-catalog.ts");

  for (const [slug, title] of canonicalLessons) {
    const page = await readSource(`app/learn/company-analysis/${slug}/page.tsx`);
    if (lessonPages.has(slug)) {
      assert.match(page, new RegExp(`<${lessonPages.get(slug)}`));
    } else {
      assert.match(page, new RegExp(`conceptId=["']${slug}["']`));
      assert.match(page, /<LessonShell/);
    }
    assert.doesNotMatch(page, /Company research|Home[^]*Explore[^]*Apple Inc\./);
    assert.match(catalog, new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"));
  }
});

test("lesson frame expresses Learn hierarchy, ordered navigation, and company-preserving links", async () => {
  const [ui, pager, catalog] = await Promise.all([
    readSource("components/paper/paper-lesson.tsx"),
    readSource("components/paper/lesson-page.tsx"),
    readSource("lib/lesson-catalog.ts"),
  ]);

  // The card names the lesson; the mat colour names its part; the header keeps a way back to Learn.
  assert.match(ui, /`Lesson \$\{lesson\.number\} of 15 · \$\{lesson\.title\}`/);
  assert.match(pager, /data-part=\{lesson\.part \?\? 6\}/);
  assert.match(await readSource("components/app-navigation.tsx"), /href: "\/learn"/);
  assert.match(pager, /getAdjacentLessons\(id\)/);
  assert.match(pager, /← Lesson \{previous\.number\}: \{previous\.question\}/);
  assert.match(pager, /Next: lesson \{next\.number\}/);
  assert.match(pager, /const slugFor = \(target: ConceptId\) => \(companyAware\.has\(target\) \? companySlug : undefined\);/);
  assert.match(await readSource("components/paper/lesson-link.tsx"), /href=\{slug \? `\$\{href\}\?company=\$\{slug\}` : href\}/);

  for (const [slug] of canonicalLessons) {
    assert.match(catalog, new RegExp(`/learn/company-analysis/${slug}`));
  }
});

test("previous and next lesson ordering follows the approved V3 question order", () => {
  const order = canonicalLessons.map(([slug]) => slug);
  assert.equal(getAdjacentLessons(order[0]).previous, null);
  assert.equal(getAdjacentLessons(order.at(-1)).next, null);
  for (let index = 0; index < order.length; index += 1) {
    const { previous, next } = getAdjacentLessons(order[index]);
    assert.equal(previous?.id ?? null, order[index - 1] ?? null);
    assert.equal(next?.id ?? null, order[index + 1] ?? null);
  }
  assert.deepEqual(
    { id: getAdjacentLessons("business-model").next?.id, number: getAdjacentLessons("business-model").next?.number },
    { id: "revenue", number: 2 },
  );
});

test("former company lesson routes permanently redirect to canonical Learn routes", async () => {
  const config = await readFile(new URL("../next.config.ts", import.meta.url), "utf8");
  const redirects = [
    ["profit", "profit"],
    ["profit-margin", "net-profit-margin"],
    ["operating-cash-flow", "operating-cash-flow"],
  ];

  for (const [oldSlug, newSlug] of redirects) {
    assert.match(config, new RegExp(`/company/aapl/${oldSlug}`));
    assert.match(config, new RegExp(`/learn/company-analysis/${newSlug}`));
  }
});

test("Explore remains company research and provides deliberate Learn links", async () => {
  const [page, company] = await Promise.all([
    readSource("app/company/[ticker]/page.tsx"),
    readSource("components/company/company.tsx"),
  ]);

  assert.match(page, /<CompanyPage data=\{data\} \/>/);
  assert.match(company, /href="\/explore">Explore</);
  assert.match(company, /Explore<\/Link>/);
  assert.match(company, /\/learn\/company-analysis\/revenue\$\{q\}/);
  assert.match(company, /\/learn\/company-analysis\/revenue-growth\$\{q\}/);
  assert.match(company, /\/learn\/company-analysis\/business-model\$\{q\}/);
  assert.doesNotMatch(`${page}${company}`, /LearningUpNext|markExplored/);
  assert.doesNotMatch(company, /id="revenue-growth"/);
});

test("desktop and mobile navigation share semantic route identity", async () => {
  const navigation = await readSource("components/app-navigation.tsx");

  assert.match(navigation, /pathname\.startsWith\("\/learn"\)/);
  assert.match(navigation, /pathname === "\/explore"/);
  assert.match(navigation, /pathname\.startsWith\("\/company\/"\)/);
  assert.match(navigation, /variant: "desktop" \| "mobile"/);
  assert.match(navigation, /aria-current=\{isCurrent \? "page"/);
});
