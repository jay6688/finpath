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

test("recommendations follow the catalog order and use the lesson question as the title", () => {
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

test("Home: a real year, the checkup it leads to, five parts, registry-driven companies, one primary CTA", async () => {
  const [page, home, data] = await Promise.all([
    readSource("app/page.tsx"),
    readSource("components/home/home.tsx"),
    readSource("lib/v3-data.ts"),
  ]);

  assert.match(page, /loadHome\(\)/);
  assert.match(data, /getSupportedCompanies\(\)/);
  assert.doesNotMatch(`${page}\n${home}`, /\[(?:[^\]]*?["'](?:AAPL|MSFT|WMT)["'])/);
  assert.match(home, /billions\(lines\["total-net-sales"\], "reported", "sales"\)/);
  assert.match(home, /<CheckupProgress sheet=\{loadSheet\(\)\} \/>/);
  assert.match(home, /<LessonList \/>/);
  assert.match(home, /data\.companies\.map/);
  // One primary call to action and one h1 on Home.
  const [headline, homePage] = [home.slice(home.indexOf("function Headline"), home.indexOf("function Opening")), home.slice(home.indexOf("export function Home("), home.indexOf("export function Learn("))];
  assert.equal((headline.match(/<PrimaryCta/g) ?? []).length, 1);
  assert.equal((headline.match(/<h1/g) ?? []).length, 1);
  assert.doesNotMatch(homePage, /<PrimaryCta|<h1/);
  assert.doesNotMatch(home, /\b(?:XP|streak|badge|level)\b|\bminutes?\b/i);
});

test("progress surfaces never treat an unhydrated visitor as a fresh learner", async () => {
  const [progress, provider] = await Promise.all([
    readSource("components/home/progress.tsx"),
    readSource("components/learning-progress-provider.tsx"),
  ]);

  assert.match(provider, /createPendingLearningProgressState/);
  assert.match(progress, /useLearningProgress/);
  assert.match(progress, /state\.isHydrated \? deriveHomeRecommendation\(state\.progress\) : null/);
  assert.match(progress, /!recommendation\s*\? "Open the course"/);
  assert.match(progress, /filled === null \? "Reading your progress…"/);
  assert.match(progress, /Course complete/);
  assert.doesNotMatch(progress, /markExplored|writeLearningProgress/);
});

test("Learn lists every lesson by part with canonical routes", async () => {
  const [page, home, list, progress] = await Promise.all(
    ["app/learn/page.tsx", "components/home/home.tsx", "components/home/lesson-list.tsx", "components/home/progress.tsx"].map(readSource),
  );
  assert.match(page, /<Learn \/>/);
  assert.match(home, /<LessonList large \/>/);
  assert.match(list, /lessonParts\.map\([^]*lessonsInPart\(part\.number\)/);
  assert.match(list, /lessonCatalog\.filter\(\(lesson\) => lesson\.part === null\)/);
  assert.match(progress, /href=\{lesson\.href\}/);
});

/* ---------------- Lesson frame ---------------- */

/** Each lesson's page function, and the earlier exercise it keeps. */
const lessonBodies = [
  ["business-model", "BusinessModelLearning", "lesson-business-model", "BusinessModelLesson"],
  ["revenue", "ChosenRevenueLearning", "lesson-revenue", "RevenueLesson"],
  ["revenue-growth", "RevenueHistory", "lesson-revenue", "GrowthLesson"],
  ["profit", "ProfitLearningJourney", "lesson-income", "ProfitLesson"],
  ["net-profit-margin", "ProfitMarginLearning", "lesson-income", "MarginLesson"],
  ["operating-cash-flow", "OperatingCashFlowLearning", "lesson-cash", "OperatingCashLesson"],
  ["investing-financing-cash-flow", "InvestingFinancingCashFlowLearning", "lesson-cash", "ActivityLesson"],
  ["free-cash-flow", "FreeCashFlowLearning", "lesson-cash", "FreeCashLesson"],
  ["balance-sheet", "BalanceSheetLearning", "lesson-position", "BalanceSheetLesson"],
  ["cash-and-debt", "MaturityPractice", "lesson-position", "CashDebtLesson"],
  ["three-statements-connect", "ThreeStatementsLearning", "lesson-position", "ThreeStatementsLesson"],
  ["eps-and-share-count", "EpsShareCountLearning", "lesson-per-share", "EpsLesson"],
  ["market-cap", "MarketCapPractice", "lesson-per-share", "MarketCapLesson"],
  ["pe-ratio", "PePractice", "lesson-per-share", "PeLesson"],
];
const lessonFiles = ["lesson-business-model", "lesson-revenue", "lesson-income", "lesson-cash", "lesson-position", "lesson-per-share"];

/** The source of one lesson's page function. */
async function lessonSource(id) {
  const [, , file, name] = lessonBodies.find(([lesson]) => lesson === id);
  const source = await readSource(`components/lessons/${file}.tsx`);
  const start = source.indexOf(`export function ${name}(`);
  assert.ok(start >= 0, name);
  const next = source.indexOf("\nexport function ", start + 1);
  return source.slice(start, next < 0 ? undefined : next);
}

test("every lesson has its desk, its notes, its sources, and keeps the earlier exercise under Practice more", async () => {
  const player = await readSource("components/paper/paper-lesson.tsx");
  assert.match(player, /const Heading = onHome \? "h2" : "h1";/);

  for (const [id, body] of lessonBodies) {
    const source = await lessonSource(id);
    assert.doesNotMatch(source, /<h1/, id);
    assert.match(source, new RegExp(`<Practice [^]*?<${body}`), id);
    assert.match(source, new RegExp(`playerProps\\("${id}"|id="${id}"`), id);
    assert.match(source, /<KeepInMind/, id);
    assert.match(source, /<Receipt|<SharesReceipt|<EpsReceipt/, id);
    assert.match(source, /<PaperKey note=/, id);
    assert.match(source, /<StepsAsText plan=\{plan\}/, id);
    assert.match(source, /<Unavailable>|<PerSharePage|<CashPage|unavailable=|plan=\{plan\}/, id);
  }
});

test("the desk comes first; the exercise, the detail and the steps as text start closed", async () => {
  const [below, page, fold] = await Promise.all([
    readSource("components/paper/below.tsx"),
    readSource("components/paper/lesson-page.tsx"),
    readSource("components/paper/fold.tsx"),
  ]);
  assert.match(below, /<details className=\{styles\.fold\} data-practice="">/);
  assert.match(below, /<details className=\{styles\.fold\} data-detail="">/);
  assert.doesNotMatch(below, /<details[^>]*\sopen/);
  assert.match(fold, /useState\(false\)/);
  assert.ok(page.indexOf("{player}") < page.indexOf("{children}"));
  for (const [id] of lessonBodies) {
    const source = await lessonSource(id);
    const order = ["<KeepInMind", 'title="Where the numbers come from"', "<Practice ", "<MoreDetail>", "<StepsAsText"].map((part) => source.indexOf(part));
    // Lesson 2's notes are written once and used twice, so they come from their own function.
    if (id === "revenue") order.shift();
    assert.ok(order.every((at, index) => at >= 0 && (index === 0 || at > order[index - 1])), `${id}: ${order}`);
  }
});

test("reaching the last step finishes lessons 1 to 14; only Revenue also completes on Next", async () => {
  const [player, link, page] = await Promise.all([
    readSource("components/paper/paper-lesson.tsx"),
    readSource("components/paper/lesson-link.tsx"),
    readSource("components/paper/lesson-page.tsx"),
  ]);
  // The owner's rule: the last step counts. Lesson 15 (part null) keeps its own, and "Try one now" on Home never counts.
  assert.match(player, /if \(last && !onHome && isHydrated && lesson\.part !== null\) markExplored\(\[lesson\.id\]\);/);
  assert.equal((player.match(/markExplored\(/g) ?? []).length, 1);
  // A check can't be skipped, so the last step means the check was answered.
  assert.match(player, /const waiting = Boolean\(\(step\?\.guess && learner\.choice === null\) \|\| \(step\?\.check && !correct\)\);/);
  assert.match(player, /if \(waiting\) \{[^]*?return;\s*\}/);
  assert.match(link, /onClick=\{\(\) => completes && markExplored\(\[completes\]\)\}/);
  assert.match(page, /getAdjacentLessons\(id\)/);
  for (const file of lessonFiles) {
    const source = await readSource(`components/lessons/${file}.tsx`);
    const uses = source.match(/completes="[a-z-]+"/g) ?? [];
    if (file === "lesson-revenue") assert.deepEqual([...new Set(uses)], ['completes="revenue"']);
    else assert.deepEqual(uses, [], file);
  }
});

test("all fifteen lessons use the paper desk; none still renders the V2 lesson shell", async () => {
  for (const lesson of lessonCatalog) {
    const page = await readSource(`app/learn/company-analysis/${lesson.id}/page.tsx`);
    assert.doesNotMatch(page, /LessonShell/, lesson.id);
    assert.match(page, /<\w+Lesson data=/, lesson.id);
    assert.match(page, /from "@\/components\/lessons\//, lesson.id);
  }
});

test("lessons 12-14: own price is yours, never saved or fetched; practice completion needs a deliberate step", async () => {
  const [practice, perShare, loader, live] = await Promise.all([
    readSource("components/lessons/price-practice.tsx"),
    readSource("components/lessons/lesson-per-share.tsx"),
    readSource("lib/v3-data-c.ts"),
    readSource("lib/lesson-scenes/live.ts"),
  ]);
  assert.match(practice, /● You choose/);
  assert.doesNotMatch(`${practice}${loader}${live}`, /localStorage|sessionStorage|market-data|market-price|Marketstack/i);
  assert.match(practice, /disabled=\{!ready \|\| done\}/);
  assert.equal((practice.match(/markExplored\(\[/g) ?? []).length, 1);
  assert.equal((practice.match(/<DoneStep id="(?:market-cap|pe-ratio)" ready=\{Boolean\(result\)\}/g) ?? []).length, 2);
  // Lesson 12 compares within the company (basic vs diluted), not across companies.
  assert.match(perShare, /Basic and diluted, same company, same year"/);
  assert.match(perShare, /<EpsShareCountLearning [^>]*part="practice"/);
  assert.match(perShare, /<EpsShareCountLearning [^>]*part="detail"/);
  assert.match(perShare, /<MarketCapLearning [^>]*part="detail"/);
  assert.match(perShare, /<PeRatioLearning [^>]*part="detail"/);
});

test("lesson 15: the checkup repeats each part's line and keeps the Capstone draft model", async () => {
  const [checkup, views, close, loader, paper] = await Promise.all([
    readSource("components/lessons/checkup-desk.tsx"),
    readSource("components/lessons/checkup-views.ts"),
    readSource("lib/lesson-scenes/close.ts"),
    readSource("lib/v3-data-c.ts"),
    readSource("components/paper/checkup-paper.tsx"),
  ]);
  // The same five functions write the closing step of a part, Home's sheet and lesson 15.
  const sheet = close.slice(close.indexOf("export function checkupSheet"));
  const order = ["businessLine(", "marginLine(", "operatingLine(", "positionLine(", "peLine("].map((line) => sheet.indexOf(line));
  assert.ok(order.every((at, index) => at > (order[index - 1] ?? 0)), String(order));
  assert.match(paper, /sheet\.lines/);
  assert.match(checkup, /<CheckupPaper sheet=\{sheet\}/);
  // Same storage key, completion rule and stances as the V2 Capstone.
  assert.match(checkup, /buildCapstoneDraftKey\(identity\)/);
  assert.match(checkup, /validateCapstoneCompletion\(draft\)/);
  assert.match(views, /labels: \{ strong: "Spread out", weak: "Concentrated", uncertain: "Not sure" \}/);
  assert.match(views, /labels: \{ strong: "Supported", weak: "Stretched", uncertain: "Not sure" \}/);
  assert.match(checkup, /Compared with what\?/);
  assert.equal((checkup.match(/markExplored\(\["capstone"\]\)/g) ?? []).length, 1);
  // All five lines must come from one filing.
  assert.match(loader, /sameFiling =[\s\S]*accession === capstone\.filing\.accession/);
});

/* ---------------- Evidence and copy ---------------- */

test("every number states its source class with words, not colour alone, and calculated paper is never red or dashed", async () => {
  const [below, words, scene, stage, css] = await Promise.all([
    readSource("components/paper/below.tsx"),
    readSource("lib/lesson-scenes/desk-words.ts"),
    readSource("lib/paper-scene.ts"),
    readSource("components/paper/paper-stage.tsx"),
    readSource("components/paper/paper.module.css"),
  ]);
  assert.match(scene, /evidenceMark[^=]*= \{ reported: "■", calculated: "▲", yours: "●", none: "○" \}/);
  assert.match(stage, /evidenceMark\[/);
  assert.match(below, /<span className="sr-only">\{saidBy\[ev\]\}: <\/span>/);
  assert.match(below, /■ White paper: the company reported it\. ▲ Light blue: FinPath calculated it\. ● Orange: you chose it\. ○ A dashed outline: not available yet\./);
  for (const kind of ["reported", "calculated", "yours", "none"]) assert.match(words, new RegExp(`${kind}: "[^"]+"`), kind);
  const calculatedRules = css.match(/[^{}]*data-ev="calculated"[^{]*\{[^}]*\}/g)?.join("\n") ?? "";
  assert.ok(calculatedRules);
  assert.doesNotMatch(calculatedRules, /dashed|#e8462a|\bred\b/i);
});

test("lesson copy keeps engineering words out of headings, keeps notes to three, and hardcodes no figure", async () => {
  const figures = /416161000000|112010000000|\b7\.46\b|\$416\.2B|\$112\.0B|\$26\.9|478834000000|132175000000|\b8\.98\b|\$478\.8B|\$132\.2B|\$27\.6/;
  for (const file of lessonFiles) {
    const component = await readSource(`components/lessons/${file}.tsx`);
    for (const match of component.matchAll(/title="([^"]+)"/g)) {
      assert.doesNotMatch(match[1], /hypothetical|reviewed|derived|educational/i, `${file}: ${match[1]}`);
    }
    for (const block of component.matchAll(/notes=\{\[([^]*?)\]\}/g)) {
      assert.ok((block[1].match(/["`],?\n/g) ?? []).length <= 3, `${file} has more than three notes`);
    }
    assert.doesNotMatch(component, figures, file);
  }
  for (const file of ["part1", "part2", "part3", "part4", "part5", "lines", "close", "live"]) {
    assert.doesNotMatch(await readSource(`lib/lesson-scenes/${file}.ts`), figures, file);
  }
});

test("navigation keeps Learn and Explore as separate modes", async () => {
  const navigation = await readSource("components/app-navigation.tsx");
  assert.match(navigation, /pathname\.startsWith\("\/learn"\)/);
  assert.match(navigation, /pathname === "\/explore"/);
});

/* ---------------- Phase A fixes ---------------- */

test("Practice more holds only practice; material that repeats the lesson sits in More detail", async () => {
  for (const [id, body] of lessonBodies) {
    if (["cash-and-debt", "market-cap", "pe-ratio"].includes(id)) continue; // their own practice components, checked below
    const source = await lessonSource(id);
    assert.match(source, new RegExp(`<Practice [^]*?<${body}[^>]*part="practice"`), `${id} practice`);
    assert.match(source, new RegExp(`<MoreDetail>[^]*?<${body}[^>]*part="detail"`), `${id} detail`);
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

test("each part has one checkup line, printed only by the part's last lesson", async () => {
  const build = await readSource("lib/lesson-scenes/build.ts");
  assert.deepEqual([...build.matchAll(/closePart\([^]*?[\s,]([1-5]),?\s*\)/g)].map((match) => Number(match[1])), [1, 2, 3, 4, 5]);
  assert.deepEqual(lessonsInPart(1).map((lesson) => lesson.id).at(-1), "revenue-growth");
  assert.deepEqual(lessonsInPart(2).map((lesson) => lesson.id).at(-1), "net-profit-margin");
  assert.deepEqual(lessonsInPart(3).map((lesson) => lesson.id).at(-1), "free-cash-flow");
  assert.deepEqual(lessonsInPart(4).map((lesson) => lesson.id).at(-1), "three-statements-connect");
  assert.deepEqual(lessonsInPart(5).map((lesson) => lesson.id).at(-1), "pe-ratio");
  // Those five pages, and no others, bring the sheet with them.
  for (const [id] of lessonBodies) {
    const closes = lessonParts.some((part) => lessonsInPart(part.number).at(-1).id === id);
    assert.equal(/sheet=\{loadSheet\(\)\}/.test(await lessonSource(id)), closes, id);
  }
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
    readSource("components/lessons/lesson-position.tsx"),
  ]);
  assert.match(loader, /company\.capabilities\.balanceSheet && company\.capabilities\[capability\]/);
  assert.match(balancePage, /loadPositionLesson\(\(await searchParams\)\.company, "balanceSheet"\)/);
  assert.match(cashDebtPage, /loadPositionLesson\(\(await searchParams\)\.company, "cashDebt"\)/);
  assert.equal((position.match(/<CompanySwitch /g) ?? []).length, 2);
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
      for (const match of source.matchAll(/["'](--[a-z0-9-]+)["']\s*[:\],]/g)) defined.add(match[1]);
    }
  }
  // Set at runtime by next/font on <html>, or inline from component state.
  for (const runtime of ["--c-display", "--c-body", "--c-num", "--c-hand", "--t", "--l", "--w", "--h", "--t-p", "--l-p", "--w-p", "--h-p", "--growth-column-count", "--net-income-share", "--change-extent", "--margin-geometry", "--bar-height", "--balance-share", "--position-magnitude"]) {
    defined.add(runtime);
  }
  const missing = [...used].filter((name) => !defined.has(name));
  assert.deepEqual(missing, []);
});

/* ---------------- Phase B review fixes ---------------- */

test("lesson 10 lays the position out in its pieces and practises the maturity switch", async () => {
  const [position, toggle, cashDebt, plan] = await Promise.all([
    readSource("components/lessons/lesson-position.tsx"),
    readSource("components/lessons/maturity-toggle.tsx"),
    readSource("components/cash-debt-learning.tsx"),
    readSource("lib/lesson-scenes/part4.ts"),
  ]);
  const lesson10 = position.slice(position.indexOf("export function CashDebtLesson"), position.indexOf("/* ---------------- Lesson 11"));
  // Every securities line is listed on its own, and says so when it is longer-dated.
  assert.match(lesson10, /p\.securityPositions\.map/);
  assert.match(lesson10, /item\.horizon === "non-current" \? " \(non-current\)" : ""/);
  assert.match(plan, /kind: "count"/);
  // Practice is the switch; the yes/no check stays in detail.
  assert.match(lesson10, /<Practice [^]*?<MaturityPractice entry=\{entry\} \/>/);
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
      "components/company/company.tsx",
      "components/lessons/lesson-position.tsx",
      "components/lessons/maturity-toggle.tsx",
    ].map(readSource),
  );
  for (const source of sources) {
    assert.doesNotMatch(source, /expect(?:s|ed)? to (?:turn|realise|become)|available right now|used within a year|beyond a year/i);
  }
  const lib = sources[0];
  assert.match(lib, /based on each instrument's underlying\n\/\/ maturity/);
  assert.match(lib, /AAPL: "they mature in more than a year"/);
});

test("each completed checkup line is one short fact, written in one place", async () => {
  const [lines, sentences] = await Promise.all([readSource("lib/lesson-scenes/lines.ts"), readSource("components/v3/business-sentences.ts")]);
  // Line 1: how the company gets paid, how big, and which way it moved.
  assert.match(lines, /\$\{line\.opener\}; sales reached \$\{billions\(line\.revenue, "reported"/);
  assert.match(lines, /growthPercent > 0 \? "up" : "down"/);
  const shorts = [...sentences.matchAll(/short: "([^"]+)"/g)];
  assert.ok(shorts.length >= 3);
  for (const short of shorts) assert.ok(short[1].split(/\s+/).length <= 30, short[1]);
  // Line 2: per $100 kept, against the year before; no net income clause.
  const marginLine = lines.slice(lines.indexOf("export function marginLine"), lines.indexOf("/** Line 3"));
  assert.doesNotMatch(marginLine, /net.?income/i);
  assert.match(marginLine, /formatPerHundred\(line\.percent\)[^]*formatPerHundred\(line\.priorPercent\)/);
  // The words of every line, for the real filings, are checked in lesson-plans.test.mjs.
  assert.doesNotMatch(lines, /strong|weak|healthy|safe|risky/i);
});

test("dark theme: a bar's fill always stands out from its track", async () => {
  const [theme, practice] = await Promise.all([readSource("styles/theme.css"), readSource("components/paper/practice.module.css")]);
  // V3.1 once drew a reported fill darker than its own track. Paper stays light on
  // the dark mats, and the one bar left on the page itself uses ink on the rule colour.
  const dark = theme.slice(theme.indexOf(':root[data-theme="dark"]'));
  const light = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const token = (name) => light(dark.match(new RegExp(`--t-${name}: (#[0-9a-f]{6});`))[1]);
  for (const paper of ["sheet", "slip", "note"]) assert.ok((token(paper) + 0.05) / (token("card") + 0.05) > 7, paper);
  assert.ok((token("ink") + 0.05) / (token("rule") + 0.05) > 7);
  const bars = practice.slice(practice.indexOf(".bars dd"));
  assert.match(bars, /\.bars dd \{[^}]*background: var\(--t-(?:rule|shade)\)/);
});

/* ---------------- Phase C review fixes ---------------- */

test("the checkup is Apple's: another company's page says so and prints Apple's line", async () => {
  const [close, build, player] = await Promise.all([
    readSource("lib/lesson-scenes/close.ts"),
    readSource("lib/lesson-scenes/build.ts"),
    readSource("components/paper/paper-lesson.tsx"),
  ]);
  assert.match(close, /plan\.company\.ticker === "AAPL" \? "apple" : "other"/);
  assert.equal((close.match(/other: "[^"]*Apple[^"]*"/g) ?? []).length, 5);
  assert.match(close, /The five lines, always Apple's, from one filing\. Null lines are never invented\./);
  // The sheet takes no company: there is nothing to pass one to.
  assert.match(build, /export (?:async )?(?:function loadSheet\(\)|const loadSheet = [^;]*\(\) =>)/);
  assert.match(player, /<Sheet promise=\{sheet\} printed=\{finished\} fresh=\{printing\} price=\{learner\.price\} \/>/);
});

test("body numbers use one decimal and gaps are worked out from exact amounts, then rounded", async () => {
  const format = await readSource("components/v3/format.ts");
  assert.doesNotMatch(format, /shownGap|roundToShownBillions/);
  assert.match(format, /unroundedGapNote = "Figures are rounded; the difference uses unrounded reported values\."/);
  assert.match(format, /formatShareBillions[^]*oneDecimal\.format/);
  const toggle = await readSource("components/lessons/maturity-toggle.tsx");
  assert.match(toggle, /const gap = held - borrowings;/);
  assert.match(toggle, /Math\.sign\(withLong - borrowings\) !== Math\.sign\(withoutLong - borrowings\)/);
  assert.match(toggle, /\{unroundedGapNote\}/);
  const cash = await readSource("components/lessons/lesson-cash.tsx");
  assert.match(cash, /formatBillions\(Math\.abs\(profit - cash\)\)/);
  assert.match(cash, /<RoundingNote>\{unroundedGapNote\}<\/RoundingNote>/);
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
    readSource("components/paper/below.tsx"),
    readSource("lib/v3-data.ts"),
    readSource("components/home/home.tsx"),
    readSource("components/lessons/lesson-revenue.tsx"),
    readSource("components/company/company.tsx"),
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

test("review fixes: plain lists, titles without full stops, sentence case, arrows only where they lead on", async () => {
  const { readdir } = await import("node:fs/promises");
  for (const folder of ["paper", "lessons", "home", "company"]) {
    const dir = new URL(`../src/components/${folder}/`, import.meta.url);
    for (const name of (await readdir(dir)).filter((item) => item.endsWith(".tsx"))) {
      const source = await readFile(new URL(name, dir), "utf8");
      for (const match of source.matchAll(/<(?:Block|Practice|Receipt|Table|Panel)\b[^>]*?title="([^"]*)"/g)) {
        assert.doesNotMatch(match[1], /[.。]$/, `${name}: ${match[1]}`);
      }
      // Buttons use the drawn arrow, not a typed one; typed ones only point back a lesson or out to the SEC.
      assert.doesNotMatch(source, /→\s*<\/(?:Link|button)>/, name);
    }
  }
  const [below, css, practice] = await Promise.all([
    readSource("components/paper/below.tsx"),
    readSource("components/paper/below.module.css"),
    readSource("components/paper/practice.module.css"),
  ]);
  // Notes are a plain list, not 01 / 02 / 03.
  assert.match(below, /<ul className=\{styles\.notes\}>\{notes\.map/);
  assert.doesNotMatch(css, /counter\(/);
  assert.match(practice, /text-transform: none/);
  assert.match(below, /\$\{practice\.bridge\} \$\{practice\.practice\}/);
});

test("text on every paper, mat and page colour meets 4.5:1 in both themes", async () => {
  const theme = await readSource("styles/theme.css");
  const split = theme.indexOf(':root[data-theme="dark"]');
  const tokens = (source) => Object.fromEntries([...source.matchAll(/--((?:t|mat)-[a-z0-9-]+): (#[0-9a-f]{6});/g)].map((match) => [match[1], match[2]]));
  const light = tokens(theme.slice(0, split));
  const dark = { ...light, ...tokens(theme.slice(split)) };
  const luminance = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (a, b) => {
    const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (high + 0.05) / (low + 0.05);
  };
  const pairs = [
    ["t-print", "t-sheet"], ["t-print-soft", "t-sheet"], ["t-print-quiet", "t-sheet"], ["t-slip-print", "t-slip"], ["t-note-print", "t-note"], ["t-print", "t-marker"],
    ["t-ink", "t-bone"], ["t-ink", "t-card"], ["t-ink-soft", "t-bone"], ["t-ink-soft", "t-card"], ["t-on-strong", "t-strong-bg"], ["t-orange-text", "t-card"], ["t-sky-deep", "t-card"],
  ];
  for (const [name, set] of [["light", light], ["dark", dark]]) {
    for (const [text, paper] of pairs) assert.ok(contrast(set[text], set[paper]) >= 4.5, `${name}: ${text} on ${paper} is ${contrast(set[text], set[paper]).toFixed(2)}`);
  }
  // The mats only get darker in the dark theme, so the light ones are the hard case.
  for (const mat of [1, 2, 3, 4, 5, 6]) assert.ok(contrast(light["t-on-mat"], light[`mat-${mat}`]) >= 4.5, `mat ${mat}`);
  for (const file of ["paper/paper", "paper/lesson", "paper/below", "paper/practice", "home/home", "company/company", "lessons/checkup"]) {
    assert.doesNotMatch(await readSource(`components/${file}.module.css`), /(^|[^-])color:\s*var\(--t-(?:orange|grey)\)/m, file);
  }
});
