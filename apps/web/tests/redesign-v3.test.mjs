import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { getLessonChapter, lessonChapters } from "../src/lib/lesson-chapters.ts";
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
    lessonChapters.map((chapter) => [chapter.title, chapter.lessons.map((lesson) => lesson.id)]),
    [
      ["How does it make money?", ["business-model", "revenue", "revenue-growth"]],
      ["How much does it earn?", ["profit", "net-profit-margin"]],
      ["Does its profit show up as cash?", ["operating-cash-flow", "investing-financing-cash-flow", "free-cash-flow"]],
      ["What does it own, and what does it owe?", ["balance-sheet", "cash-and-debt", "three-statements-connect"]],
      ["At a price you choose, how many times its yearly earnings is that?", ["eps-and-share-count", "market-cap", "pe-ratio"]],
      ["Finish: your company checkup", ["capstone"]],
    ],
  );
  const grouped = lessonChapters.flatMap((chapter) => chapter.lessons.map((lesson) => lesson.id));
  assert.deepEqual(grouped, lessonCatalog.map((lesson) => lesson.id));
  assert.equal(new Set(grouped).size, 15);
  assert.equal(getLessonChapter("capstone").id, "finish-the-checkup");

  for (const part of lessonParts) {
    assert.deepEqual(
      lessonsInPart(part.number).map((lesson) => lesson.id),
      lessonChapters[part.number - 1].lessons.map((lesson) => lesson.id),
    );
  }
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
];

test("stage A lessons use the V3 skeleton and keep their V2 teaching body in Work it through", async () => {
  const ui = await readSource("components/v3/ui.tsx");
  assert.equal((ui.match(/<h1/g) ?? []).length, 1);

  for (const [conceptId, file, body] of v3Lessons) {
    const component = await readSource(`components/v3/${file}.tsx`);
    assert.doesNotMatch(component, /<h1/);
    assert.match(component, new RegExp(`<WorkItThrough[^]*<${body}`));
    assert.match(component, new RegExp(`<LessonPager conceptId="${conceptId}"`));
    assert.match(component, /<SayLine/);
    assert.match(component, /<Notes/);
    assert.match(component, /<Receipt/);
  }
});

test("Work it through sits after the big number and before the checkup line; receipts start collapsed", async () => {
  const ui = await readSource("components/v3/ui.tsx");
  assert.match(ui, /<details className=\{styles\.receipt\}>/);
  assert.doesNotMatch(ui, /<details className=\{styles\.receipt\} open/);
  for (const file of ["lesson-business-model", "lesson-revenue", "lesson-income"]) {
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
    Promise.all(["lesson-business-model", "lesson-income"].map((file) => readSource(`components/v3/${file}.tsx`))),
  ]);
  assert.match(pager, /if \(completeCurrentOnNext\) markExplored\(\[conceptId\]\)/);
  assert.match(pager, /getAdjacentLessons\(conceptId\)/);
  assert.equal((revenue.match(/completeCurrentOnNext/g) ?? []).length, 1);
  assert.match(revenue, /<LessonPager conceptId="revenue"[^>]*completeCurrentOnNext/);
  for (const source of others) assert.doesNotMatch(source, /completeCurrentOnNext/);
});

test("lessons 6 to 15 keep the shared lesson chrome until their stages", async () => {
  const [shell, sequence] = await Promise.all([
    readSource("components/lesson-shell.tsx"),
    readSource("components/lesson-sequence-navigation.tsx"),
  ]);
  assert.equal((shell.match(/<h1/g) ?? []).length, 1);
  assert.match(shell, /getLessonChapter\(conceptId\)/);
  assert.match(sequence, /getAdjacentLessons\(currentConceptId\)/);
  assert.match(sequence, /markExplored\(\[currentConceptId\]\)/);
  for (const slug of ["operating-cash-flow", "balance-sheet", "market-cap", "capstone"]) {
    assert.match(await readSource(`app/learn/company-analysis/${slug}/page.tsx`), /<LessonShell/);
  }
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
  for (const file of ["lesson-business-model", "lesson-revenue", "lesson-income"]) {
    const component = await readSource(`components/v3/${file}.tsx`);
    for (const match of component.matchAll(/title="([^"]+)"/g)) {
      assert.doesNotMatch(match[1], /hypothetical|reviewed|derived|educational/i, `${file}: ${match[1]}`);
    }
    for (const block of component.matchAll(/notes=\{\[([^]*?)\]\}/g)) {
      assert.ok((block[1].match(/",?\n/g) ?? []).length <= 3, `${file} has more than three notes`);
    }
    assert.doesNotMatch(component, /416161000000|112010000000|\b7\.46\b|\$416\.2B|\$112\.0B|\$26\.9/);
  }
});

test("navigation keeps Learn and Explore as separate modes", async () => {
  const navigation = await readSource("components/app-navigation.tsx");
  assert.match(navigation, /pathname\.startsWith\("\/learn"\)/);
  assert.match(navigation, /pathname === "\/explore"/);
});
