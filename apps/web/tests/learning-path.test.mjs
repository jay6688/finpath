import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  conceptIds,
  createDefaultLearningProgress,
  deriveConceptState,
  deriveCurrentConcept,
  deriveHomeRecommendation,
  getBrowserStorage,
  LEARNING_PROGRESS_STORAGE_KEY,
  markConceptsExplored,
  readLearningProgress,
  writeLearningProgress,
} from "../src/lib/learning-progress.ts";

const readSource = (relativePath) =>
  readFile(new URL(`../src/${relativePath}`, import.meta.url), "utf8");

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      values.set(key, value);
    },
  };
}

test("a fresh browser starts at Business Model, the first V3 lesson", () => {
  const progress = readLearningProgress(memoryStorage());

  assert.deepEqual(progress, createDefaultLearningProgress());
  assert.equal(deriveCurrentConcept(progress), "business-model");
  assert.equal(deriveConceptState("business-model", progress), "current");
  assert.equal(deriveConceptState("revenue", progress), "available");
  assert.equal(deriveConceptState("revenue-growth", progress), "available");
  assert.equal(deriveConceptState("profit", progress), "available");
  assert.equal(deriveHomeRecommendation(progress).action, "Start");
  assert.equal(
    deriveHomeRecommendation(progress).href,
    "/learn/company-analysis/business-model",
  );
});

test("device-local progress writes and reads only versioned concept IDs", () => {
  const storage = memoryStorage();
  const progress = markConceptsExplored(createDefaultLearningProgress(), ["revenue"]);

  assert.equal(writeLearningProgress(storage, progress), true);
  assert.deepEqual(readLearningProgress(storage), {
    version: 1,
    exploredConceptIds: ["revenue"],
  });

  const serialized = storage.getItem(LEARNING_PROGRESS_STORAGE_KEY);
  assert.doesNotMatch(serialized, /416|Revenue value|SEC/i);
});

test("V2 progress is kept by ID; a V2 learner who finished Revenue to Margin is sent to the new first lesson", () => {
  const storage = memoryStorage({
    [LEARNING_PROGRESS_STORAGE_KEY]: JSON.stringify({
      version: 1,
      exploredConceptIds: [
        "revenue",
        "revenue-growth",
        "profit",
        "net-profit-margin",
      ],
    }),
  });

  const progress = readLearningProgress(storage);
  assert.deepEqual(progress.exploredConceptIds, [
    "revenue",
    "revenue-growth",
    "profit",
    "net-profit-margin",
  ]);
  assert.equal(deriveCurrentConcept(progress), "business-model");
  assert.equal(deriveConceptState("profit", progress), "explored");
  assert.equal(deriveHomeRecommendation(progress).action, "Start");
  assert.equal(
    deriveHomeRecommendation(progress).href,
    "/learn/company-analysis/business-model",
  );
  const withBusinessModel = markConceptsExplored(progress, ["business-model"]);
  assert.equal(deriveCurrentConcept(withBusinessModel), "operating-cash-flow");
});

test("V2 progress through Operating Cash Flow resumes at the next unexplored V3 lesson", () => {
  const storage = memoryStorage({
    [LEARNING_PROGRESS_STORAGE_KEY]: JSON.stringify({
      version: 1,
      exploredConceptIds: [
        "revenue",
        "revenue-growth",
        "profit",
        "net-profit-margin",
        "operating-cash-flow",
        "business-model",
      ],
    }),
  });

  const progress = readLearningProgress(storage);
  assert.equal(deriveCurrentConcept(progress), "investing-financing-cash-flow");
  assert.equal(
    deriveHomeRecommendation(progress).href,
    "/learn/company-analysis/investing-financing-cash-flow",
  );
});

test("V2 progress through Free Cash Flow advances to Balance Sheet without a storage migration", () => {
  const storage = memoryStorage({
    [LEARNING_PROGRESS_STORAGE_KEY]: JSON.stringify({
      version: 1,
      exploredConceptIds: [
        "revenue",
        "revenue-growth",
        "profit",
        "net-profit-margin",
        "operating-cash-flow",
        "investing-financing-cash-flow",
        "free-cash-flow",
        "business-model",
      ],
    }),
  });

  const progress = readLearningProgress(storage);
  assert.equal(deriveCurrentConcept(progress), "balance-sheet");
  assert.equal(
    deriveHomeRecommendation(progress).href,
    "/learn/company-analysis/balance-sheet",
  );
});

test("malformed, old-version, and unavailable storage fail to the honest default", () => {
  const malformed = memoryStorage({ [LEARNING_PROGRESS_STORAGE_KEY]: "{not-json" });
  const oldVersion = memoryStorage({
    [LEARNING_PROGRESS_STORAGE_KEY]: JSON.stringify({
      version: 0,
      exploredConceptIds: ["profit"],
    }),
  });
  const throwingStorage = {
    getItem() {
      throw new Error("storage disabled");
    },
    setItem() {
      throw new Error("storage disabled");
    },
  };

  assert.deepEqual(readLearningProgress(malformed), createDefaultLearningProgress());
  assert.deepEqual(readLearningProgress(oldVersion), createDefaultLearningProgress());
  assert.deepEqual(readLearningProgress(throwingStorage), createDefaultLearningProgress());
  assert.equal(writeLearningProgress(throwingStorage, createDefaultLearningProgress()), false);

  const incompleteRevenue = memoryStorage({
    [LEARNING_PROGRESS_STORAGE_KEY]: JSON.stringify({
      version: 1,
      exploredConceptIds: ["revenue", "unknown-concept"],
    }),
  });
  assert.deepEqual(readLearningProgress(incompleteRevenue), {
    version: 1,
    exploredConceptIds: ["revenue"],
  });
});

test("a browser that blocks access to localStorage remains usable", () => {
  const blockedWindow = {};
  Object.defineProperty(blockedWindow, "localStorage", {
    get() {
      throw new DOMException("Access denied", "SecurityError");
    },
  });

  assert.equal(getBrowserStorage(blockedWindow), null);
  assert.deepEqual(
    readLearningProgress(getBrowserStorage(blockedWindow)),
    createDefaultLearningProgress(),
  );
  assert.equal(
    writeLearningProgress(
      getBrowserStorage(blockedWindow),
      createDefaultLearningProgress(),
    ),
    false,
  );
});

test("partial, nearly complete, duplicate, and unknown progress normalize predictably", () => {
  const firstTen = conceptIds.slice(0, 10);
  const firstFourteen = conceptIds.slice(0, 14);

  assert.equal(
    deriveCurrentConcept({ version: 1, exploredConceptIds: firstTen }),
    "three-statements-connect",
  );
  assert.equal(
    deriveCurrentConcept({ version: 1, exploredConceptIds: firstFourteen }),
    "capstone",
  );

  const storage = memoryStorage({
    [LEARNING_PROGRESS_STORAGE_KEY]: JSON.stringify({
      version: 1,
      exploredConceptIds: [
        ...conceptIds,
        "revenue",
        "unknown-concept",
        "capstone",
      ],
    }),
  });
  const complete = readLearningProgress(storage);
  assert.deepEqual(complete.exploredConceptIds, conceptIds);
  assert.equal(deriveCurrentConcept(complete), null);
  assert.equal(deriveHomeRecommendation(complete).action, "Review");
});

test("the progress provider listens for same-key changes from other tabs", async () => {
  const provider = await readSource("components/learning-progress-provider.tsx");

  assert.match(provider, /event\.key === LEARNING_PROGRESS_STORAGE_KEY/);
  assert.match(provider, /window\.addEventListener\("storage", syncProgress\)/);
  assert.match(provider, /window\.removeEventListener\("storage", syncProgress\)/);
});

test("current is always the first lesson, in catalog order, not yet explored", () => {
  let progress = createDefaultLearningProgress();
  for (let index = 0; index < conceptIds.length; index += 1) {
    assert.equal(deriveCurrentConcept(progress), conceptIds[index]);
    progress = markConceptsExplored(progress, [conceptIds[index]]);
  }
  assert.equal(deriveCurrentConcept(progress), null);
  assert.equal(deriveHomeRecommendation(progress).action, "Review");
  assert.deepEqual(conceptIds, [
    "business-model",
    "revenue",
    "revenue-growth",
    "profit",
    "net-profit-margin",
    "operating-cash-flow",
    "investing-financing-cash-flow",
    "free-cash-flow",
    "balance-sheet",
    "cash-and-debt",
    "three-statements-connect",
    "eps-and-share-count",
    "market-cap",
    "pe-ratio",
    "capstone",
  ]);
});

test("using a future lesson never invents earlier progress", () => {
  const futureFirst = markConceptsExplored(createDefaultLearningProgress(), [
    "net-profit-margin",
  ]);

  assert.deepEqual(futureFirst.exploredConceptIds, ["net-profit-margin"]);
  assert.equal(deriveCurrentConcept(futureFirst), "business-model");
  assert.equal(deriveHomeRecommendation(futureFirst).action, "Start");
  assert.equal(deriveConceptState("profit", futureFirst), "available");
  assert.equal(deriveConceptState("net-profit-margin", futureFirst), "explored");
});

test("Revenue and Revenue Growth keep independent meaningful completion triggers", async () => {
  const [explorer, context, sequence] = await Promise.all([
    readSource("components/revenue-growth-explorer.tsx"),
    readSource("components/revenue-history-context.tsx"),
    readSource("components/paper/lesson-link.tsx"),
  ]);
  const progress = markConceptsExplored(createDefaultLearningProgress(), ["revenue"]);

  assert.deepEqual(progress.exploredConceptIds, ["revenue"]);
  assert.match(explorer, /id=\{part === "detail" \? undefined : "revenue-growth"\}/);
  assert.match(explorer, /markExplored\(\["revenue-growth"\]\)/);
  // Revenue also completes on Next; no other lesson page passes "completes".
  assert.match(sequence, /onClick=\{\(\) => completes && markExplored\(\[completes\]\)\}/);
  const revenue = await readSource("components/lessons/lesson-revenue.tsx");
  assert.equal((revenue.match(/completes="/g) ?? []).length, 2);
  assert.equal((revenue.match(/completes="revenue"/g) ?? []).length, 2);
  assert.doesNotMatch(context, /markExplored|useLearningProgress/);
  assert.doesNotMatch(explorer, /useEffect\([^]*markExplored/);
});

test("Profit and Net Profit Margin record meaningful use without requiring correctness", async () => {
  const [profit, margin] = await Promise.all([
    readSource("components/profit-learning-journey.tsx"),
    readSource("components/profit-margin-learning.tsx"),
  ]);

  assert.match(
    profit,
    /allTransformationsInspected[^]*function completeLesson\(\)[^]*if \(!allTransformationsInspected\) return[^]*markExplored\(\["profit"\]\)/,
  );
  assert.doesNotMatch(
    profit.slice(
      profit.indexOf("function selectLine"),
      profit.indexOf("function completeLesson"),
    ),
    /markExplored/,
  );
  assert.match(margin, /if \(selectedChoice\)[^]*markExplored\(\["net-profit-margin"\]\)/);
  assert.doesNotMatch(margin, /if \(supportedAnswer\)[^]*markExplored/);
});

test("Home and Learn expose derived states, real routes, and no fabricated duration", async () => {
  const [home, path, navigation, catalog] = await Promise.all([
    readSource("components/home/progress.tsx"),
    readSource("components/home/home.tsx"),
    readSource("components/app-navigation.tsx"),
    readSource("lib/lesson-catalog.ts"),
  ]);

  assert.match(home, /isHydrated \? deriveHomeRecommendation\(state\.progress\) : null/);
  assert.match(home, /isHydrated \? deriveConceptState\(id, state\.progress\) : "pending"/);
  assert.match(home, /data-state=\{state\}/);
  assert.match(await readSource("components/home/lesson-list.tsx"), /lessonParts\.map/);
  assert.match(home, /Course complete/);
  assert.match(path, /<LessonList large \/>/);
  assert.match(catalog, /export function lessonsInPart/);
  assert.match(catalog, /href: "\/learn\/company-analysis\/operating-cash-flow"/);
  assert.doesNotMatch(path, /href=.*More concepts coming/);
  assert.match(navigation, /href: "\/learn"/);
  assert.doesNotMatch(`${home}${path}`, /\b(?:minute|minutes|min)\b/i);
});

test("every progress state recommends its canonical Learn route", () => {
  let progress = createDefaultLearningProgress();
  const expected = [
    ["business-model", "/learn/company-analysis/business-model"],
    ["revenue", "/learn/company-analysis/revenue"],
    ["revenue-growth", "/learn/company-analysis/revenue-growth"],
    ["profit", "/learn/company-analysis/profit"],
    ["net-profit-margin", "/learn/company-analysis/net-profit-margin"],
    ["operating-cash-flow", "/learn/company-analysis/operating-cash-flow"],
    ["investing-financing-cash-flow", "/learn/company-analysis/investing-financing-cash-flow"],
    ["free-cash-flow", "/learn/company-analysis/free-cash-flow"],
    ["balance-sheet", "/learn/company-analysis/balance-sheet"],
    ["cash-and-debt", "/learn/company-analysis/cash-and-debt"],
    ["three-statements-connect", "/learn/company-analysis/three-statements-connect"],
    ["eps-and-share-count", "/learn/company-analysis/eps-and-share-count"],
    ["market-cap", "/learn/company-analysis/market-cap"],
    ["pe-ratio", "/learn/company-analysis/pe-ratio"],
    ["capstone", "/learn/company-analysis/capstone"],
  ];

  for (const [conceptId, href] of expected) {
    const recommendation = deriveHomeRecommendation(progress);
    assert.equal(recommendation.conceptId, conceptId);
    assert.equal(recommendation.href, href);
    progress = markConceptsExplored(progress, [conceptId]);
  }
});
