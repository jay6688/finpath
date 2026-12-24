import assert from "node:assert/strict";
import test from "node:test";

import { toGo } from "../src/lib/lesson-scenes/to-go.ts";
import { applyLive, liveFacts, liveValue, newLearner, toldSentence } from "../src/lib/lesson-scenes/live.ts";
import { businessLine } from "../src/lib/lesson-scenes/lines.ts";
import { growthPlan } from "../src/lib/lesson-scenes/part1.ts";
import { profitPlan } from "../src/lib/lesson-scenes/part2.ts";
import { activityPlan, operatingCashPlan } from "../src/lib/lesson-scenes/part3.ts";
import { plainText } from "../src/lib/lesson-scenes/write.ts";
import { sceneProblems } from "../src/lib/paper-scene.ts";
import { appleSheet, chainOf, incomeEntry, plansFor, revenueEntry, snapshots } from "./plan-fixture.mjs";

const plans = { AAPL: plansFor("AAPL"), MSFT: plansFor("MSFT") };
const everyPlan = Object.entries(plans).flatMap(([ticker, byLesson]) =>
  Object.entries(byLesson).filter(([, plan]) => plan).map(([lesson, plan]) => ({ ticker, lesson: Number(lesson), plan })),
);
const text = (step) => [...step.say, step.line ?? []].map((rich) => plainText(rich)).join(" ");
const step = (plan, id) => plan.steps.find((item) => item.id === id);
const strip = (scene, id) => scene.items.find((item) => item.id === id);

test("every lesson has a plan, 4 to 9 steps, and ends with a question and a sentence", () => {
  assert.equal(everyPlan.length, 14 + 11);
  for (const { ticker, lesson, plan } of everyPlan) {
    const where = `${ticker} lesson ${lesson}`;
    const ids = plan.steps.map((item) => item.id);
    assert.equal(new Set(ids).size, ids.length, `${where}: step ids are unique`);
    assert.ok(ids.length >= 4 && ids.length <= 9, `${where}: ${ids.length} steps`);
    const closes = [3, 5, 8, 11, 14].includes(lesson);
    assert.deepEqual(ids.slice(closes ? -3 : -2), closes ? ["check", "say", "print"] : ["check", "say"], where);
    plan.steps.forEach((item, index) => {
      assert.equal(Boolean(item.button), index < ids.length - 1, `${where} ${item.id}: a button on every step but the last`);
      assert.notEqual(item.button, "Next");
      assert.doesNotMatch(text(item), /undefined|NaN|null|\$-|, \.|\s\./u, `${where} ${item.id}`);
      if (item.guess) assert.ok(item.guess.right >= 0 && item.guess.right < item.guess.choices.length);
      if (item.check) assert.ok(item.check.answer < item.check.choices.length);
    });
  }
});

test("every figure that names a source has one, and no source is made up", () => {
  for (const { ticker, lesson, plan } of everyPlan) {
    const used = new Set();
    for (const item of plan.steps) {
      for (const rich of [...item.say, item.line ?? [], item.toggle?.on ?? [], item.toggle?.off ?? []]) for (const piece of rich) if (piece.source) used.add(piece.source);
      for (const paper of item.scene.items) {
        if (paper.source) used.add(paper.source);
        for (const line of paper.lines ?? []) if (line.source) used.add(line.source);
      }
    }
    for (const key of used) assert.ok(plan.sources[key], `${ticker} lesson ${lesson}: ${key}`);
  }
});

test("a guess is asked in lessons 3-4, 6-9 and 12, and the right answer is the company's own", () => {
  const right = (ticker, lesson) => {
    const first = plans[ticker][lesson].steps[0];
    return first.guess ? first.guess.choices[first.guess.right] : null;
  };
  assert.equal(right("AAPL", 3), "Longer");
  assert.equal(right("AAPL", 4), "Less than a third");
  assert.equal(right("AAPL", 6), "More cash");
  assert.equal(right("AAPL", 7), "Its shareholders");
  assert.equal(right("MSFT", 7), "Equipment and buildings");
  assert.equal(right("AAPL", 8), "A small piece");
  assert.equal(right("MSFT", 8), "Most of it");
  assert.equal(right("AAPL", 9), "Less than it owns");
  assert.equal(right("AAPL", 12), "About $9");
});

test("lesson 5 says nothing about the answer before the cut", () => {
  const plan = plans.AAPL[5];
  const answer = step(plan, "kept").scene.items.find((item) => item.id === "kept").value;
  const digits = answer.replace("$", "");
  const first = JSON.stringify(plan.steps[0]);
  assert.ok(!first.includes(digits));
  assert.ok(!first.includes("net profit margin"));
  assert.equal(plan.steps[0].scene.items.length, 1);
});

test("Microsoft's lesson 7 runs short, borrows from cash it had, and ends at the reported change", () => {
  const plan = plans.MSFT[7];
  const { cash, exchangeRateEffect } = chainOf(snapshots().MSFT);
  const amount = (evidence) => evidence.reportedFact.value;
  const { operating, investing, financing, reportedChange } = cash.activityEvidence;
  assert.equal(amount(operating) + amount(investing) + amount(financing) + amount(exchangeRateEffect), amount(reportedChange));
  assert.equal(strip(step(plan, "need").scene, "need").look, "chalk");
  assert.equal(strip(step(plan, "need").scene, "need").amount, -amount(financing));
  assert.equal(strip(step(plan, "had").scene, "had").amount, -amount(reportedChange));
  const end = strip(step(plan, "end").scene, "end");
  assert.equal(end.value, "−$9.3B");
  assert.match(text(step(plan, "end")), /came from exchange rates/u);
  assert.match(text(step(plan, "say")), /Apple’s investing activities/u);
  assert.ok(step(plan, "say").note);
});

test("lesson 7 draws nothing when the activities do not add up to the change", () => {
  const { MSFT } = snapshots();
  const chain = chainOf(MSFT);
  chain.cash.activityEvidence.financing.reportedFact.value += 1;
  assert.equal(activityPlan({ company: plans.MSFT[7].company, chain, apple: null, presentation: { activities: [] }, equipment: "", question: "" }), null);
});

test("sales that fell are drawn as a chalk gap, and the words say fell", () => {
  const { AAPL } = snapshots();
  const latest = AAPL.overview.series.reduce((a, b) => (a.fiscalYear > b.fiscalYear ? a : b));
  latest.value = 400_000_000_000;
  const plan = growthPlan(revenueEntry(AAPL.overview), "Apple gets paid", "?");
  const extra = strip(step(plan, "extra").scene, "extra");
  assert.equal(extra.look, "chalk");
  assert.equal(extra.name, "Less than last year");
  assert.equal(extra.from, latest.value);
  assert.match(text(step(plan, "now")), /so it is shorter/u);
  assert.equal(step(plan, "start").guess.right, 1);
  assert.match(text(step(plan, "say")), /, down 3\.9%\./u);
  assert.match(text(step(plan, "years")), /grew in two of these four years/u);
  for (const item of plan.steps) assert.deepEqual(sceneProblems(item.scene), []);
});

test("other income that is a cost is cut off, not taped on", () => {
  const { AAPL } = snapshots();
  const income = incomeEntry(AAPL.incomeStatement);
  const { lines } = income;
  lines["other-income-expense-net"] = -2_000_000_000;
  lines["income-before-income-taxes"] = lines["operating-income"] - 2_000_000_000;
  lines["net-income"] = lines["income-before-income-taxes"] - lines["income-tax-provision"];
  const plan = profitPlan(income, "?");
  assert.equal(step(plan, "running").button, "Cut off other costs");
  assert.ok(strip(step(plan, "other").scene, "other").cut);
  for (const item of plan.steps) assert.deepEqual(sceneProblems(item.scene), []);
});

test("adjustments and timing are taped or cut by their sign, and the strips always end equal", () => {
  const chain = chainOf(snapshots().AAPL);
  const cash = chain.cash.operatingCashFlow.reportedFact.value;
  const line = { id: "x", amount: 0, semanticRole: "non-cash-effect" };
  for (const [profit, costs] of [[132e9, 28e9], [132e9, 5e9], [160e9, -30e9], [160e9, 10e9], [120e9, -10e9]]) {
    chain.netIncome.reportedFact.value = profit;
    const timing = cash - profit - costs;
    const plan = operatingCashPlan({
      company: plans.AAPL[6].company, chain, apple: chain, question: "?",
      presentation: { adjustmentGroups: [{ amount: costs, lines: [{ ...line, amount: costs }] }, { amount: timing, lines: [] }] },
    });
    const at = `profit ${profit}, costs ${costs}, timing ${timing}`;
    assert.equal(step(plan, "cash").button.startsWith(costs < 0 ? "Cut" : "Tape"), true, at);
    assert.equal(step(plan, "costs").icon, timing < 0 ? "cut" : "tape", at);
    const { items } = step(plan, "timing").scene;
    const top = items.filter((item) => item.kind === "strip" && item.row === 0).reduce((sum, item) => sum + item.amount, 0);
    assert.equal(top, cash, `${at}: the taped strip is exactly as long as the cash`);
    for (const item of plan.steps) assert.deepEqual(sceneProblems(item.scene), [], at);
  }
});

test("the learner's price, guess and switch change the drawing, and are never figures of their own", () => {
  const cap = plans.AAPL[13];
  const facts = liveFacts(cap.steps);
  const state = { ...newLearner, price: 100 };
  const total = step(cap, "total");
  const shares = snapshots().AAPL.sharesOutstanding.fact.value;
  assert.equal(strip(applyLive(total.scene, total.live, state), "total").amount, shares * 100);
  assert.equal(liveValue("total", state, facts), "$1.5T");
  assert.equal(liveValue("price", state, facts), "$100");
  const pe = plans.AAPL[14];
  assert.equal(liveValue("ratio", newLearner, liveFacts(pe.steps)), "22.27");
  const count = step(pe, "count");
  assert.equal(strip(applyLive(count.scene, count.live, state), "slip").amount, 100);
  const [first, kept] = plans.AAPL[5].steps;
  assert.ok(strip(applyLive(first.scene, first.live, state), "flag"));
  assert.equal(strip(applyLive(kept.scene, kept.live, { ...state, skipped: true }), "flag"), undefined);
  const decide = step(plans.AAPL[10], "count");
  const faded = applyLive(decide.scene, decide.live, { ...state, counted: false }).items.filter((item) => item.faded);
  assert.equal(faded.length, 2);
});

test("one neutral sentence about the guess, and none without a guess", () => {
  const first = plans.AAPL[4].steps[0];
  assert.equal(toldSentence(first, { ...newLearner, choice: 2 }), " You guessed that.");
  assert.equal(toldSentence(first, { ...newLearner, choice: 0 }), " You guessed “more than half”.");
  assert.equal(toldSentence(first, { ...newLearner, choice: 0, skipped: true }), "");
  assert.equal(toldSentence(first, newLearner), "");
});

test("the checkup lines are one fact each, about 30 words at most", () => {
  const { lines, sources } = appleSheet();
  assert.equal(lines.length, 5);
  for (const line of lines) {
    assert.ok(plainText(line).split(/\s+/u).length <= 34, plainText(line));
    for (const piece of line) if (piece.source) assert.ok(sources[piece.source]);
  }
  assert.equal(plainText(lines[4], ({ live }) => (live === "price" ? "$200" : "22.27")), "At $200 a share — a price I chose — that would be 22.27 times Apple’s FY2026 diluted EPS.");
  const flat = { opener: "Apple gets paid", revenue: 1e9, fiscalYear: 2026 };
  assert.match(plainText(businessLine({ ...flat, growthPercent: null })), /in FY2026\.$/u);
  assert.match(plainText(businessLine({ ...flat, growthPercent: 0.04 })), /about the same as the year before\.$/u);
  assert.match(plainText(businessLine({ ...flat, growthPercent: -3 })), /, down 3\.0%\.$/u);
  assert.equal(toGo(4), "Four to go.");
  assert.match(toGo(0), /All five lines/u);
});
