import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { deskRows } from "../src/lib/lesson-scenes/desk-words.ts";
import { looksOff, withRounding } from "../src/lib/lesson-scenes/rounding.ts";
import { plainText, say } from "../src/lib/lesson-scenes/write.ts";
import { plansFor } from "./plan-fixture.mjs";

const plans = { AAPL: plansFor("AAPL"), MSFT: plansFor("MSFT") };
const noted = (plan) => plan.steps.filter((step) => step.rounded).map((step) => step.id);
const figures = (step) => [...step.say.map(plainText), ...deskRows(step.scene)].join(" ").match(/\$[\d,]+\.\dB/gu).map((text) => Number(text.replace(/[$,B]/gu, "")));

test("the note goes by the printed figures: 145.1 − 9.0 = 136.1 needs none, 133.0 + 0.1 = 133.2 does", () => {
  assert.equal(looksOff({ terms: [145_100_000_000, -9_000_000_000], total: 136_100_000_000 }), false);
  assert.equal(looksOff({ terms: [133_040_000_000, 140_000_000], total: 133_180_000_000 }), true);
  // 0.1 + 0.2 is not 0.3 in floating point; it is on the page.
  assert.equal(looksOff({ terms: [100_000_000, 200_000_000], total: 300_000_000 }), false);
  // Amounts that both round up, and a fall instead of a rise.
  assert.equal(looksOff({ terms: [1_060_000_000, 1_060_000_000], total: 2_120_000_000 }), true);
  assert.equal(looksOff({ terms: [5_000_000_000, -7_000_000_000], total: -2_000_000_000 }), false);
});

const scene = { unit: "billions", max: 1, step: 1, minor: 1, rows: 1, items: [] };
const planOf = (...lines) => ({ company: {}, question: "", sources: {}, steps: lines.map((line, index) => ({ id: `step-${index}`, say: [say([line])], scene })) });

test("the note shows only where a reader can check the sum, and never for a gap that isn't rounding", () => {
  const off = { terms: [1_060_000_000, 1_060_000_000], total: 2_120_000_000 };
  assert.deepEqual(noted(withRounding(planOf("$1.1B and $1.1B make $2.1B."), [off])), ["step-0"]);
  // One of the two equal pieces is missing.
  assert.deepEqual(noted(withRounding(planOf("$1.1B is part of $2.1B."), [off])), []);
  assert.deepEqual(noted(withRounding(planOf("$1.1B and $1.1B make $2.1B."), [{ ...off, total: 2_130_000_000 }])), []);
  // The last step's figure plus this step's piece gives this step's total.
  const chain = { terms: [1_060_000_000, 3_060_000_000], total: 4_120_000_000 };
  assert.deepEqual(noted(withRounding(planOf("$1.1B so far.", "Add $3.1B and it is $4.1B.", "$3.1B of $4.1B."), [chain])), ["step-1"]);
  assert.equal(withRounding(planOf("$1.1B less $3.1B is a gap of $2.1B."), [{ terms: [1_060_000_000, -3_140_000_000], total: -2_080_000_000, gap: true }]).steps[0].rounded, "gap");
  assert.equal(withRounding(planOf("From $3.1B to $5.2B, a gap of $2.0B."), [{ terms: [5_150_000_001, -3_140_000_000], total: 2_010_000_001, gap: true }]).steps[0].rounded, "gap");
});

test("lesson 8's sum adds up as printed, so its card has no note; lesson 4's tax step doesn't, so it has one", () => {
  const free = plans.AAPL[8].steps.find((step) => step.id === "free");
  const [left, piece] = [Math.max(...figures(free)), Math.min(...figures(free))];
  const cash = figures(plans.AAPL[8].steps[0])[0];
  assert.equal(Math.round((cash - piece) * 10), Math.round(left * 10));
  assert.deepEqual(noted(plans.AAPL[8]), []);

  const amounts = Object.fromEntries(plans.AAPL[4].steps.flatMap((step) => step.scene.items.filter((item) => item.kind === "strip" && item.value).map((item) => [`${step.id}:${item.id}`, Number(item.value.replace(/[^\d.]/gu, ""))])));
  assert.notEqual(Math.round((amounts["other:main"] - amounts["tax:tax"]) * 10), Math.round(amounts["tax:main"] * 10));
  assert.ok(noted(plans.AAPL[4]).includes("tax"));
});

test("no lesson decides about the note by hand", async () => {
  for (const part of [1, 2, 3, 4, 5]) {
    assert.doesNotMatch(await readFile(new URL(`../src/lib/lesson-scenes/part${part}.ts`, import.meta.url), "utf8"), /rounded:/u, `part${part}.ts`);
  }
});
