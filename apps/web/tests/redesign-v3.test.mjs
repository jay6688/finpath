import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  getLesson,
  lessonCatalog,
  lessonParts,
  lessonQuestionFor,
  lessonsInPart,
} from "../src/lib/lesson-catalog.ts";
import {
  conceptIds,
  createDefaultLearningProgress,
  deriveHomeRecommendation,
  markConceptsExplored,
} from "../src/lib/learning-progress.ts";

const readSource = (relativePath) =>
  readFile(new URL(`../src/${relativePath}`, import.meta.url), "utf8");

/* ---------------- Curriculum ---------------- */

test("five parts and a finishing lesson present every lesson exactly once, in catalog order", () => {
  assert.deepEqual(
    lessonParts.map((part) => [part.question, lessonsInPart(part.number).map((lesson) => lesson.id)]),
    [
      ["How does it make money?", ["business-model", "revenue", "revenue-growth"]],
      ["How much does it earn?", ["profit", "net-profit-margin"]],
      ["Does its profit show up as cash?", ["operating-cash-flow", "investing-financing-cash-flow", "free-cash-flow"]],
      ["What does it own, and what does it owe?", ["balance-sheet", "cash-and-debt", "three-statements-connect"]],
      ["At a price you choose, how many times its yearly earnings is that?", ["eps-and-share-count", "market-cap", "pe-ratio"]],
    ],
  );
  const grouped = [...lessonParts.flatMap((part) => lessonsInPart(part.number).map((lesson) => lesson.id)), "capstone"];
  assert.deepEqual(grouped, lessonCatalog.map((lesson) => lesson.id));
  assert.equal(new Set(grouped).size, 15);
  assert.equal(getLesson("capstone").part, null);
  assert.deepEqual(lessonCatalog.map((lesson) => lesson.number), Array.from({ length: 15 }, (_, index) => index + 1));
});

test("lesson titles are questions; concept names stay as subtitles; wording follows the approved checkup", () => {
  for (const lesson of lessonCatalog.slice(0, 14)) {
    assert.match(lesson.question, /\?$/u);
  }
  assert.equal(lessonParts[4].question, "At a price you choose, how many times its yearly earnings is that?");
  assert.equal(getLesson("market-cap").question, "If each share cost $X, what would the whole company cost?");
  assert.doesNotMatch(lessonParts.map((part) => part.question).join(" "), /stable|healthy|cheap|expensive|good|bad/i);
  assert.equal(
    lessonQuestionFor(getLesson("business-model"), "Walmart"),
    "What does Walmart actually sell, and who pays for it?",
  );
  for (const lesson of lessonCatalog) {
    assert.doesNotMatch(lesson.question, /hypothetical|reviewed|derived|educational/i);
  }
});

test("recommendations follow the V3 order and use the lesson question as the title", () => {
  const fresh = createDefaultLearningProgress();
  const partial = markConceptsExplored(fresh, ["business-model", "revenue"]);
  const complete = markConceptsExplored(fresh, conceptIds);

  assert.deepEqual(
    [deriveHomeRecommendation(fresh).conceptId, deriveHomeRecommendation(fresh).action, deriveHomeRecommendation(fresh).title],
    ["business-model", "Start", getLesson("business-model").question],
  );
  assert.deepEqual(
    [deriveHomeRecommendation(partial).conceptId, deriveHomeRecommendation(partial).action],
    ["revenue-growth", "Continue"],
  );
  assert.deepEqual(
    [deriveHomeRecommendation(complete).conceptId, deriveHomeRecommendation(complete).action],
    ["capstone", "Review"],
  );
});

/* ---------------- Home and Learn ---------------- */

test("Home: real-number hero, checkup endpoint, five parts, registry-driven companies, one primary CTA", async () => {
  const [page, home, data] = await Promise.all([
    readSource("app/page.tsx"),
    readSource("components/v3/home.tsx"),
    readSource("lib/v3-data.ts"),
  ]);

  assert.match(page, /loadHome\(\)/);
  assert.match(data, /getSupportedCompanies\(\)/);
  assert.doesNotMatch(`${page}\n${home}`, /\[(?:[^\]]*?["'](?:AAPL|MSFT|WMT)["'])/);
  assert.match(home, /<Num\s+kind="reported"/);
  assert.match(home, /<CheckupProgress \/>/);
  assert.match(home, /<LessonParts \/>/);
  assert.match(home, /data\.companies\.map/);
  // One primary call to action on Home.
  const homeSection = home.slice(home.indexOf("export function V3Home"), home.indexOf("export function V3Learn"));
  assert.equal((homeSection.match(/<PrimaryCta/g) ?? []).length, 1);
  assert.equal((homeSection.match(/<h1/g) ?? []).length, 1);
  assert.doesNotMatch(home, /\b(?:XP|streak|badge|level)\b|\bminutes?\b/i);
});

test("progress surfaces never treat an unhydrated visitor as a fresh learner", async () => {
  const [progress, provider] = await Promise.all([
    readSource("components/v3/progress.tsx"),
    readSource("components/learning-progress-provider.tsx"),
  ]);

  assert.match(provider, /createPendingLearningProgressState/);
  assert.match(progress, /useLearningProgress/);
  assert.match(progress, /state\.isHydrated \? deriveHomeRecommendation\(state\.progress\) : null/);
  assert.match(progress, /if \(!recommendation\)[^]*Open the course/);
  assert.match(progress, /Reading your progress…/);
  assert.match(progress, /Course complete/);
  assert.doesNotMatch(progress, /markExplored|writeLearningProgress/);
});

test("Learn lists every lesson by part with canonical routes", async () => {
  const [page, home] = await Promise.all([readSource("app/learn/page.tsx"), readSource("components/v3/home.tsx")]);
  assert.match(page, /<V3Learn \/>/);
  assert.match(home, /<LessonParts showGoals \/>/);
  const progress = await readSource("components/v3/progress.tsx");
  assert.match(progress, /href=\{lesson\.href\}/);
});

/* ---------------- Lesson frame ---------------- */

const v3Lessons = [
  ["business-model", "lesson-business-model", "BusinessModelLearning"],
  ["revenue", "lesson-revenue", "RevenueLearning"],
  ["revenue-growth", "lesson-revenue", "RevenueHistory"],
  ["profit", "lesson-income", "ProfitLearningJourney"],
  ["net-profit-margin", "lesson-income", "ProfitMarginLearning"],
  ["operating-cash-flow", "lesson-cash", "OperatingCashFlowLearning"],
  ["investing-financing-cash-flow", "lesson-cash", "InvestingFinancingCashFlowLearning"],
  ["free-cash-flow", "lesson-cash", "FreeCashFlowLearning"],
  ["balance-sheet", "lesson-position", "BalanceSheetLearning"],
  ["cash-and-debt", "lesson-position", "CashDebtLearning"],
  ["three-statements-connect", "lesson-position", "ThreeStatementsLearning"],
];
const v3Files = ["lesson-business-model", "lesson-revenue", "lesson-income", "lesson-cash", "lesson-position"];

test("V3 lessons use the V3 skeleton and keep their V2 teaching body in Work it through", async () => {
  const ui = await readSource("components/v3/ui.tsx");
  assert.equal((ui.match(/<h1/g) ?? []).length, 1);

  for (const [conceptId, file, body] of v3Lessons) {
    const component = await readSource(`components/v3/${file}.tsx`);
    assert.doesNotMatch(component, /<h1/);
    // Lesson 2 renders the same body and pager through company-scope.tsx (CompanyRevenueLearning, CompanyLessonPager).
    assert.match(component, new RegExp(`<WorkItThrough[^]*<(Company)?${body}`));
    assert.match(component, new RegExp(`<(Company)?LessonPager conceptId="${conceptId}"`));
    assert.match(component, new RegExp(`<LessonTop lesson=`));
    assert.match(component, /<SayLine/);
    assert.match(component, /<Notes/);
    assert.match(component, /<Receipt/);
  }
});

test("Work it through sits after the big number and before the checkup line; receipts start collapsed", async () => {
  const ui = await readSource("components/v3/ui.tsx");
  assert.match(ui, /<details className=\{styles\.receipt\}>/);
  assert.doesNotMatch(ui, /<details className=\{styles\.receipt\} open/);
  for (const file of v3Files) {
    const component = await readSource(`components/v3/${file}.tsx`);
    for (const lessonSource of component.split(/export function /).slice(1)) {
      if (!lessonSource.includes("<WorkItThrough")) continue;
      assert.ok(lessonSource.indexOf("<Hero") < lessonSource.indexOf("<WorkItThrough"));
      assert.ok(lessonSource.indexOf("<WorkItThrough") < lessonSource.indexOf("<SayLine"));
    }
  }
});

test("the pager keeps per-lesson completion: only Revenue completes on Next", async () => {
  const [pager, revenue, others] = await Promise.all([
    readSource("components/v3/pager.tsx"),
    readSource("components/v3/lesson-revenue.tsx"),
    Promise.all(v3Files.filter((file) => file !== "lesson-revenue").map((file) => readSource(`components/v3/${file}.tsx`))),
  ]);
  assert.match(pager, /if \(completeCurrentOnNext\) markExplored\(\[conceptId\]\)/);
  assert.match(pager, /getAdjacentLessons\(conceptId\)/);
  assert.equal((revenue.match(/completeCurrentOnNext/g) ?? []).length, 1);
  assert.match(revenue, /<LessonPager conceptId="revenue"[^>]*completeCurrentOnNext/);
  for (const source of others) assert.doesNotMatch(source, /completeCurrentOnNext/);
});

test("all fifteen lessons use the V3 frame; none still renders the V2 lesson shell", async () => {
  for (const lesson of lessonCatalog) {
    const page = await readSource(`app/learn/company-analysis/${lesson.id}/page.tsx`);
    assert.doesNotMatch(page, /LessonShell/, lesson.id);
    assert.match(page, /<V3\w+Lesson/, lesson.id);
  }
});

test("lessons 12-14: own price is yours, never saved or fetched; completion needs a deliberate step", async () => {
  const [labs, perShare, loader] = await Promise.all([
    readSource("components/v3/price-labs.tsx"),
    readSource("components/v3/lesson-per-share.tsx"),
    readSource("lib/v3-data-c.ts"),
  ]);
  assert.match(labs, /<span aria-hidden="true">●<\/span> You choose/);
  assert.doesNotMatch(`${labs}${loader}`, /localStorage|sessionStorage|market-data|market-price|Marketstack/i);
  assert.match(labs, /disabled=\{!ready \|\| done\}/);
  assert.equal((labs.match(/markExplored\(/g) ?? []).length, 2);
  // Lesson 12 compares within the company (basic vs diluted), not across companies.
  assert.match(perShare, /Basic and diluted, same company, same year"/);
  assert.match(perShare, /<EpsShareCountLearning part="practice"/);
  assert.match(perShare, /<EpsShareCountLearning part="detail"/);
  assert.match(perShare, /<MarketCapLearning part="detail"/);
  assert.match(perShare, /<PeRatioLearning part="detail"/);
});

test("lesson 15: the checkup repeats each part's line and keeps the Capstone draft model", async () => {
  const [checkup, lines, loader] = await Promise.all([
    readSource("components/v3/checkup.tsx"),
    readSource("components/v3/checkup-lines.tsx"),
    readSource("lib/v3-data-c.ts"),
  ]);
  for (const line of ["howItGetsPaidShort", "<MarginLine", "<OperatingClause", "<PositionLine", "<PeLine"]) {
    assert.ok(checkup.includes(line), line);
  }
  // Same storage key, completion rule and stances as the V2 Capstone.
  assert.match(checkup, /buildCapstoneDraftKey\(identity\)/);
  assert.match(checkup, /validateCapstoneCompletion\(draft\)/);
  assert.match(checkup, /labels: \{ strong: "Spread out", weak: "Concentrated", uncertain: "Not sure" \}/);
  assert.match(checkup, /labels: \{ strong: "Supported", weak: "Stretched", uncertain: "Not sure" \}/);
  assert.match(checkup, /Compared with what\?/);
  assert.equal((checkup.match(/markExplored\(\["capstone"\]\)/g) ?? []).length, 1);
  // All five lines must come from one filing.
  assert.match(loader, /sameFiling =[\s\S]*accession === capstone\.filing\.accession/);
  assert.match(lines, /export function PeLine/);
});

/* ---------------- Evidence and copy ---------------- */

test("every number states its source class with words, not colour alone, and calculated values are never red or dashed", async () => {
  const [ui, css] = await Promise.all([readSource("components/v3/ui.tsx"), readSource("components/v3/v3.module.css")]);
  assert.match(ui, /reported: \{ shape: "■"/);
  assert.match(ui, /yours: \{ shape: "●"/);
  assert.match(ui, /calculated: \{ shape: "▲"/);
  assert.match(ui, /unknown: \{ shape: "○"/);
  assert.match(ui, /<span className=\{styles\.numSource\}>/);
  const calculatedRules = css.match(/\.numCalculated[^{]*\{[^}]*\}/g)?.join("\n") ?? "";
  assert.doesNotMatch(calculatedRules, /dashed|#e8462a|red/i);
});

test("V3 lesson copy keeps engineering words out of headings and keeps notes to three", async () => {
  for (const file of v3Files) {
    const component = await readSource(`components/v3/${file}.tsx`);
    for (const match of component.matchAll(/title="([^"]+)"/g)) {
      assert.doesNotMatch(match[1], /hypothetical|reviewed|derived|educational/i, `${file}: ${match[1]}`);
    }
    for (const block of component.matchAll(/notes=\{\[([^]*?)\]\}/g)) {
      assert.ok((block[1].match(/",?\n/g) ?? []).length <= 3, `${file} has more than three notes`);
    }
    assert.doesNotMatch(component, /416161000000|112010000000|\b7\.46\b|\$416\.2B|\$112\.0B|\$26\.9|478834000000|132175000000|\b8\.98\b|\$478\.8B|\$132\.2B|\$27\.6/);
  }
});

test("navigation keeps Learn and Explore as separate modes", async () => {
  const navigation = await readSource("components/app-navigation.tsx");
  assert.match(navigation, /pathname\.startsWith\("\/learn"\)/);
  assert.match(navigation, /pathname === "\/explore"/);
});

/* ---------------- Phase A fixes ---------------- */

test("Work it through holds only practice; material that repeats the skeleton sits in More detail", async () => {
  const pairs = [
    ["lesson-business-model", "BusinessModelLearning"],
    ["lesson-revenue", "RevenueLearning"],
    ["lesson-revenue", "RevenueHistory"],
    ["lesson-income", "ProfitLearningJourney"],
    ["lesson-income", "ProfitMarginLearning"],
    ["lesson-cash", "OperatingCashFlowLearning"],
    ["lesson-cash", "InvestingFinancingCashFlowLearning"],
    ["lesson-cash", "FreeCashFlowLearning"],
    ["lesson-position", "BalanceSheetLearning"],
    ["lesson-position", "ThreeStatementsLearning"],
  ];
  for (const [file, body] of pairs) {
    const component = await readSource(`components/v3/${file}.tsx`);
    assert.match(component, new RegExp(`<WorkItThrough[^]*?<(Company)?${body}[^>]*part="practice"`), `${body} practice`);
    assert.match(component, new RegExp(`more=\\{[^]*?<(Company)?${body}[^>]*part="detail"`), `${body} detail`);
  }
  // Practice keeps each lesson's own completion trigger; detail never completes.
  for (const [file, id] of [
    ["business-model-learning", "business-model"],
    ["revenue-growth-explorer", "revenue-growth"],
    ["profit-learning-journey", "profit"],
    ["profit-margin-learning", "net-profit-margin"],
    ["operating-cash-flow-learning", "operating-cash-flow"],
    ["investing-financing-cash-flow-learning", "investing-financing-cash-flow"],
    ["free-cash-flow-learning", "free-cash-flow"],
    ["balance-sheet-learning", "balance-sheet"],
    ["cash-debt-learning", "cash-and-debt"],
    ["three-statements-learning", "three-statements-connect"],
  ]) {
    const source = await readSource(`components/${file}.tsx`);
    assert.match(source, new RegExp(`markExplored\\(\\["${id}"\\]\\)`));
    assert.match(source, /part\?: "practice" \| "detail"/);
  }
});

test("the margin page writes the per-$100 amount with one decimal in V3", async () => {
  const [ruler, margin] = await Promise.all([
    readSource("components/revenue-ruler.tsx"),
    readSource("components/profit-margin-learning.tsx"),
  ]);
  assert.match(ruler, /mode === "full"\s*\?\s*presentation\.normalizedPerHundred\.displayAmount\.toFixed\(2\)\s*:\s*presentation\.ratio\.displayPercent\.toFixed\(1\)/);
  assert.match(margin, /const decimals = part === undefined \? 2 : 1;/);
  assert.match(ruler, /if \(mode === "derivation"\) return derivation;/);
});

test("each part has one checkup line: earlier lessons draft it, the last lesson completes it", async () => {
  const ui = await readSource("components/v3/ui.tsx");
  assert.match(ui, /export function SayLine\(\{\s*conceptId/);
  assert.match(ui, /lessonsInPart\(lesson\.part\)/);
  assert.match(ui, /complete \? "complete" : `draft \$\{step\} of \$\{partLessons\.length\}`/);
  const expected = [
    ["lesson-business-model", "business-model"],
    ["lesson-revenue", "revenue"],
    ["lesson-revenue", "revenue-growth"],
    ["lesson-income", "profit"],
    ["lesson-income", "net-profit-margin"],
    ["lesson-cash", "operating-cash-flow"],
    ["lesson-cash", "investing-financing-cash-flow"],
    ["lesson-cash", "free-cash-flow"],
    ["lesson-position", "balance-sheet"],
    ["lesson-position", "cash-and-debt"],
    ["lesson-position", "three-statements-connect"],
  ];
  for (const [file, id] of expected) {
    assert.match(await readSource(`components/v3/${file}.tsx`), new RegExp(`<SayLine\\s+conceptId="${id}"`));
  }
  assert.deepEqual(lessonsInPart(1).map((lesson) => lesson.id).at(-1), "revenue-growth");
  assert.deepEqual(lessonsInPart(2).map((lesson) => lesson.id).at(-1), "net-profit-margin");
  assert.deepEqual(lessonsInPart(3).map((lesson) => lesson.id).at(-1), "free-cash-flow");
  assert.deepEqual(lessonsInPart(4).map((lesson) => lesson.id).at(-1), "three-statements-connect");
});

test("phase B practice drops what the skeleton already shows; the detail keeps it", async () => {
  const read = (file) => readSource(`components/${file}.tsx`);
  // Boundary caveats are reading, not practice.
  for (const file of [
    "operating-cash-flow-learning",
    "investing-financing-cash-flow-learning",
    "free-cash-flow-learning",
    "balance-sheet-learning",
    "cash-debt-learning",
  ]) {
    assert.match(await read(file), /\{showDetail \? \(\s*<>\s*<aside className=\{styles\.boundaries\}/, file);
  }
  // Lesson 7: totals and balance bridge repeat the Compare section and receipt.
  const [trace, activity] = await Promise.all([read("cash-activity-trace"), read("investing-financing-cash-flow-learning")]);
  assert.match(trace, /view\?: "full" \| "lines" \| "totals"/);
  assert.match(activity, /view=\{part === undefined \? "full" : "lines"\}/);
  assert.match(activity, /part === "detail" \? \(\s*<CashActivityTrace\s+content=\{lessonContent\}\s+view="totals"/);
  // Lessons 9-11: panels that repeat a note or the hero sit in detail.
  assert.match(await read("balance-sheet-learning"), /\{showDetail \? \(\s*<>\s*<section className=\{styles\.timeFrame\}/);
  assert.match(await read("cash-debt-learning"), /\{showDetail \? \(\s*<>\s*<figure className=\{styles\.comparison\}/);
  const three = await read("three-statements-learning");
  assert.match(three, /\{showDetail \? \(\s*<>\s*<section className="three-statements-stage" data-three-stage="roles">/);
  // Lesson 11: the trace is a demonstration, so it sits in detail; practice is the date check.
  assert.match(three, /\{showDetail \? \(\s*<>\s*<section className="three-statements-stage" data-three-stage="trace">/);
  assert.match(three, /\{showPractice \? \(\s*<>\s*<section className="three-statements-stage" data-three-stage="completion">/);
  assert.equal((three.match(/markExplored\(\["three-statements-connect"\]\)/g) ?? []).length, 1);
});

test("lessons 9 and 10 check their own capability and switch company by URL", async () => {
  const [loader, balancePage, cashDebtPage, position] = await Promise.all([
    readSource("lib/v3-data-b.ts"),
    readSource("app/learn/company-analysis/balance-sheet/page.tsx"),
    readSource("app/learn/company-analysis/cash-and-debt/page.tsx"),
    readSource("components/v3/lesson-position.tsx"),
  ]);
  assert.match(loader, /company\.capabilities\.balanceSheet && company\.capabilities\[capability\]/);
  assert.match(balancePage, /loadPositionLesson\(\(await searchParams\)\.company, "balanceSheet"\)/);
  assert.match(cashDebtPage, /loadPositionLesson\(\(await searchParams\)\.company, "cashDebt"\)/);
  assert.equal((position.match(/<CompanySwitcher/g) ?? []).length, 2);
  assert.match(position, /checked this connection for \$\{apple10K\(connection\?\.filing\.fiscalYear\)\} only/);
  assert.doesNotMatch(`${loader}${position}`, /112010000000|111482000000|35934000000|359241000000|132175000000|145097000000|36305000000|404548000000/);
});

test("every CSS variable the app uses is defined somewhere (no silent dark-on-dark fallbacks)", async () => {
  const { readdir } = await import("node:fs/promises");
  const { join } = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const root = fileURLToPath(new URL("../src/", import.meta.url));
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile() && /\.(css|tsx)$/.test(entry.name))
    .map((entry) => join(entry.parentPath ?? entry.path, entry.name));
  const sources = await Promise.all(files.map((file) => readFile(file, "utf8")));
  const used = new Set();
  const defined = new Set();
  for (const [index, source] of sources.entries()) {
    if (files[index].endsWith(".css")) {
      for (const match of source.matchAll(/var\((--[a-z0-9-]+)/g)) used.add(match[1]);
      for (const match of source.matchAll(/(--[a-z0-9-]+)\s*:/g)) defined.add(match[1]);
    } else {
      for (const match of source.matchAll(/["'](--[a-z0-9-]+)["']\s*[:\]]/g)) defined.add(match[1]);
    }
  }
  // Set at runtime by next/font on <html>, or inline from component state.
  for (const runtime of ["--c-display", "--c-body", "--c-num", "--growth-column-count", "--net-income-share", "--change-extent", "--margin-geometry", "--bar-height", "--balance-share", "--position-magnitude", "--chapter-tone", "--fill", "--i"]) {
    defined.add(runtime);
  }
  const missing = [...used].filter((name) => !defined.has(name));
  assert.deepEqual(missing, []);
});

/* ---------------- Phase B review fixes ---------------- */

test("lesson 10 splits the position into its pieces and practises the maturity switch", async () => {
  const [position, toggle, cashDebt] = await Promise.all([
    readSource("components/v3/lesson-position.tsx"),
    readSource("components/v3/maturity-toggle.tsx"),
    readSource("components/cash-debt-learning.tsx"),
  ]);
  const lesson10 = position.slice(position.indexOf("export function V3CashDebtLesson"), position.indexOf("/* ---------------- Lesson 11"));
  // No single cash-and-securities total as the big number.
  assert.match(lesson10, /<Hero>[^]*<PositionPieces entry=\{current\} \/>[^]*<\/Hero>/);
  assert.doesNotMatch(lesson10, /size="xl"/);
  assert.match(position, /data-long=\{piece\.long \? "" : undefined\}/);
  // Practice is the switch; the yes/no check moved to detail.
  assert.match(lesson10, /<WorkItThrough[^]*<MaturityLab entry=\{current\} \/>/);
  assert.doesNotMatch(lesson10, /part="practice"/);
  assert.match(cashDebt, /\{showDetail \? \(\s*<>\s*<section className=\{styles\.application\}/);
  assert.match(toggle, /role="switch"/);
  assert.match(toggle, /aria-checked=\{include\}/);
  assert.equal((toggle.match(/markExplored\(\["cash-and-debt"\]\)/g) ?? []).length, 1);
  // A company without longer-dated securities is told so, never shown a 0.
  assert.match(toggle, /nonCurrentSecurities: number \| null/);
  assert.match(toggle, /so the switch changes nothing here/);
});

test("maturity wording comes from the filing and makes no liquidity claim", async () => {
  const sources = await Promise.all(
    [
      "lib/balance-sheet-learning.ts",
      "components/cash-debt-learning.tsx",
      "components/v3/explore.tsx",
      "components/v3/lesson-position.tsx",
      "components/v3/maturity-toggle.tsx",
    ].map(readSource),
  );
  for (const source of sources) {
    assert.doesNotMatch(source, /expect(?:s|ed)? to (?:turn|realise|become)|available right now|used within a year|beyond a year/i);
  }
  const lib = sources[0];
  assert.match(lib, /based on each instrument's underlying\n\/\/ maturity/);
  assert.match(lib, /AAPL: "they mature in more than a year"/);
});

test("each completed checkup line is one short fact; drafts state only their own lesson", async () => {
  const [revenue, income, cash, position, sentences] = await Promise.all([
    readSource("components/v3/lesson-revenue.tsx"),
    readSource("components/v3/lesson-income.tsx"),
    readSource("components/v3/lesson-cash.tsx"),
    readSource("components/v3/lesson-position.tsx"),
    readSource("components/v3/business-sentences.ts"),
  ]);
  const sentenceOf = (source, id) => {
    const at = source.indexOf(`conceptId="${id}"`);
    const start = source.indexOf("sentence={", at);
    return source.slice(start, source.indexOf("lookAt=", start));
  };
  // Line 1: how the company gets paid, how big, and which way it moved.
  assert.match(sentenceOf(revenue, "revenue-growth"), /^sentence=\{\s*<BusinessLine\s+opener=\{businessSentence\(selected\)\}/);
  const lineSource = await readSource("components/v3/checkup-lines.tsx");
  assert.match(lineSource, /\{opener\}; sales reached <InlineNum kind="reported">/);
  assert.match(lineSource, /growthPercent > 0 \? "up" : "down"/);
  for (const short of sentences.matchAll(/short: "([^"]+)"/g)) {
    assert.ok(short[1].split(/\s+/).length <= 30, short[1]);
  }
  // Line 2: per $100 kept, against the year before; no net income clause.
  assert.match(sentenceOf(income, "net-profit-margin"), /^sentence=\{<MarginLine income=\{apple\} prior=\{prior\} \/>\}/);
  const lines = await readSource("components/v3/checkup-lines.tsx");
  const marginLine = lines.slice(lines.indexOf("export function MarginLine"), lines.indexOf("/** Line 3"));
  assert.doesNotMatch(marginLine, /net-income/);
  assert.match(marginLine, /perHundred\(income\)[^]*perHundred\(prior\)/);
  // Line 3 and line 4: one clause each, not the drafts stacked together. Lessons 6-8
  // always write Apple's line, whichever company the page shows.
  assert.match(sentenceOf(cash, "free-cash-flow"), /^sentence=\{<OperatingClause data=\{apple\} \/>\}/);
  assert.match(sentenceOf(cash, "operating-cash-flow"), /^sentence=\{<OperatingDraft data=\{apple\} \/>\}/);
  assert.match(sentenceOf(cash, "investing-financing-cash-flow"), /^sentence=\{<ActivityClause data=\{apple\} \/>\}/);
  assert.match(sentenceOf(position, "cash-and-debt"), /^sentence=\{<CashBorrowDraft entry=\{current\} \/>\}/);
  assert.match(sentenceOf(position, "three-statements-connect"), /^sentence=\{<PositionLine entry=\{position\} \/>\}/);
});

test("bars are a tinted track with a solid fill, never a bordered box", async () => {
  const css = await readSource("components/v3/v3.module.css");
  const track = css.match(/\.barTrack \{[^}]*\}/)?.[0] ?? "";
  assert.doesNotMatch(track, /border/);
  // V3.1: the track tint follows the theme; in light mode it is still on-strong (#fffaf3) at 16%.
  assert.match(css, /\.tone_navy \.barTrack \{\s*background: color-mix\(in srgb, var\(--t-on-strong\) 16%, transparent\);\s*\}/);
});

/* ---------------- Phase C review fixes ---------------- */

test("the checkup is Apple's: another company's sentence is labelled and never counted", async () => {
  const ui = await readSource("components/v3/ui.tsx");
  assert.match(ui, /export const checkupCompany = \{ ticker: "AAPL"/);
  assert.match(ui, /company\.ticker !== checkupCompany\.ticker/);
  assert.match(ui, /’s version, not in your checkup/);
  assert.match(ui, /Your checkup uses \{checkupCompany\.shortName\}/);
  // Every lesson that can switch company passes the company to its line.
  const switchers = [
    ["lesson-business-model", "business-model", "company={company}"],
    ["lesson-revenue", "revenue", "company={entry.company}"],
    ["lesson-revenue", "revenue-growth", "company={selected}"],
    ["lesson-position", "balance-sheet", "company={data.selected}"],
    ["lesson-position", "cash-and-debt", "company={data.selected}"],
    ["lesson-per-share", "eps-and-share-count", "company={data.selected}"],
    ["price-labs", "market-cap", "company={company}"],
    ["price-labs", "pe-ratio", "company={company}"],
  ];
  for (const [file, id, prop] of switchers) {
    const source = await readSource(`components/v3/${file}.tsx`);
    const at = source.indexOf(`<SayLine\n`, source.indexOf(`conceptId="${id}"`) - 60);
    assert.ok(source.slice(at, at + 200).includes(prop), `${id} passes its company`);
  }
});

test("body numbers use one decimal and gaps are worked out from exact amounts, then rounded", async () => {
  const format = await readSource("components/v3/format.ts");
  assert.doesNotMatch(format, /shownGap|roundToShownBillions/);
  assert.match(format, /unroundedGapNote = "Figures are rounded; the difference uses unrounded reported values\."/);
  assert.match(format, /formatShareBillions[^]*oneDecimal\.format/);
  const toggle = await readSource("components/v3/maturity-toggle.tsx");
  assert.match(toggle, /const gap = held - borrowings;/);
  assert.match(toggle, /Math\.sign\(withLong - borrowings\) !== Math\.sign\(withoutLong - borrowings\)/);
  assert.match(toggle, /\{unroundedGapNote\}/);
  const cash = await readSource("components/v3/lesson-cash.tsx");
  assert.match(cash, /formatBillions\(Math\.abs\(ni - ocf\)\)/);
  assert.match(cash, /\{unroundedGapNote\}/);
  for (const file of [
    "balance-sheet-learning",
    "cash-activity-trace",
    "cash-debt-learning",
    "eps-share-count-learning",
    "free-cash-flow-learning",
    "operating-cash-flow-learning",
    "profit-to-cash-trace",
    "quantitative-ledger",
    "three-statements-learning",
  ]) {
    assert.doesNotMatch(await readSource(`components/${file}.tsx`), /minimumFractionDigits: 3|toFixed\(3\)/, file);
  }
});

test("a newer annual filing is named, not used, wherever the latest Revenue is the headline", async () => {
  const [ui, data, home, revenue, explore] = await Promise.all([
    readSource("components/v3/ui.tsx"),
    readSource("lib/v3-data.ts"),
    readSource("components/v3/home.tsx"),
    readSource("components/v3/lesson-revenue.tsx"),
    readSource("components/v3/explore.tsx"),
  ]);
  assert.match(ui, /export function NewerFilingNote/);
  assert.match(ui, /if \(!newerFiling\) return null;/);
  assert.match(ui, /FinPath hasn’t checked it yet, so these\s+numbers stay at FY\{fiscalYear\}/);
  assert.match(data, /newerFiling: overview\.newerAnnualFiling \?\? null/);
  assert.match(home, /<NewerFilingNote companyName=\{apple\.company\.name\}/);
  assert.equal((revenue.match(/<NewerFilingNote /g) ?? []).length, 2);
  assert.match(explore, /<NewerFilingNote/);
});

/* ---------------- "AI-made look" review fixes ---------------- */

test("review fixes: no redundant eyebrows, numbered notes, title full stops, coloured phrase or button arrows", async () => {
  const { readdir } = await import("node:fs/promises");
  const dir = new URL("../src/components/v3/", import.meta.url);
  const files = (await readdir(dir)).filter((name) => name.endsWith(".tsx"));
  const sources = Object.fromEntries(await Promise.all(files.map(async (name) => [name, await readFile(new URL(name, dir), "utf8")])));
  for (const [name, source] of Object.entries(sources)) {
    // A8: these eyebrows only repeated the title.
    assert.doesNotMatch(source, /label="(Compare|What you can say now|How we got this number|How we got these numbers|Keep in mind)"/, name);
    // B29: section titles end without a full stop.
    for (const match of source.matchAll(/<(?:Section|WorkItThrough)\b[^>]*?title="([^"]*)"/g)) {
      assert.doesNotMatch(match[1], /[.。]$/, `${name}: ${match[1]}`);
    }
  }
  // A9 / C2: notes are a plain list, not 01 / 02 / 03.
  const css = await readSource("components/v3/v3.module.css");
  assert.match(sources["ui.tsx"], /<ul>\n\s*\{notes\.slice\(0, 3\)/);
  assert.doesNotMatch(css, /counter\(note/);
  // A6: the Home heading is one colour.
  assert.doesNotMatch(css, /\.homeLine em \{[^}]*var\(--orange/);
  // A5: arrows only on previous / next lessons.
  assert.doesNotMatch(sources["progress.tsx"], /→/);
  assert.doesNotMatch(sources["explore.tsx"].replace(/\{[a-z.]*startDate\} → \{[a-z.]*endDate\}|startDate\} → \$\{/g, ""), /→<\/Link>|} →</);
  // A7: sentence case except table headers.
  assert.match(css, /\.workBridge :not\(th\):not\(thead \*\) \{\n  text-transform: none !important;/);
  // B1: no second frame inside Work it through.
  assert.match(sources["ui.tsx"], /\$\{styles\.workBridge\} \$\{styles\.practice\}/);
  // M0: short feedback, off for reduced motion.
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\n  \.root :is\(button, a, summary\) \{\n    transition: none;/);
});

test("key text meets 4.5:1: orange and grey stay for marks and fills, not text", async () => {
  const css = await readSource("components/v3/v3.module.css");
  assert.match(css, /\.keyYours \{ color: var\(--orange-text\); \}/);
  assert.match(css, /\.keyUnknown \{ color: var\(--ink-soft\); \}/);
  assert.doesNotMatch(css, /(^|[^-])color:\s*var\(--(orange|grey)\)/m);
});
