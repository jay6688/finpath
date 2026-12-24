import assert from "node:assert/strict";
import test from "node:test";

import { freeBeside, layoutScene, measureScene, placeLabel, rulerMarks, scaleFor, sceneProblems } from "../src/lib/paper-scene.ts";
import { plansFor, snapshots } from "./plan-fixture.mjs";

const sizes = [
  { width: 960, height: 760 },
  { width: 900, height: 620 },
  { width: 366, height: 260 },
  { width: 336, height: 150 },
  { width: 296, height: 120, asking: true },
  { width: 280, height: 120, mode: "desk" },
];
const close = (a, b, message) => assert.ok(Math.abs(a - b) < 0.01, `${message}: ${a} and ${b}`);

/** Every scene of every lesson, for each company with a snapshot. */
function* scenes(data = snapshots()) {
  for (const ticker of Object.keys(data)) {
    for (const [lesson, plan] of Object.entries(plansFor(ticker, data))) {
      for (const step of plan?.steps ?? []) yield { where: `${ticker} lesson ${lesson}, ${step.id}`, scene: step.scene };
    }
  }
}

test("a strip is as long as its amount, at every size", () => {
  let checked = 0;
  for (const { where, scene } of scenes()) {
    assert.deepEqual(sceneProblems(scene), [], where);
    for (const size of sizes) {
      const { geo, boxes } = layoutScene(scene, size);
      for (const item of scene.items) {
        const box = boxes.get(item.id);
        assert.ok(box.w >= 0 && box.h >= 0, `${where} ${item.id} has no negative size`);
        if (item.kind !== "strip") continue;
        close(box.w, Math.max(1, item.amount * geo.scale), `${where} ${item.id} length`);
        close(box.x, geo.left + item.from * geo.scale, `${where} ${item.id} start`);
        assert.ok(box.x >= 0 && box.x + box.w <= size.width + 0.5, `${where} ${item.id} stays on the stage at ${size.width}`);
        checked += 1;
      }
    }
  }
  assert.ok(checked > 1500, "the loop really ran");
});

test("a cut piece starts at the cut, and the pieces add up to the strip they came from", () => {
  for (const ticker of ["AAPL", "MSFT"]) {
    for (const [lesson, plan] of Object.entries(plansFor(ticker))) {
      plan?.steps.forEach((step, index) => {
        const before = plan.steps[index - 1]?.scene.items ?? [];
        for (const item of step.scene.items) {
          if (item.kind !== "strip" || !item.cut) continue;
          assert.equal(item.from, item.cut.at);
          if (before.some((old) => old.id === item.id)) continue;
          const source = before.find((old) => old.id === item.cut.of);
          if (!source || source.kind !== "strip") continue;
          const unit = plan.steps[index - 1].scene.unit === step.scene.unit;
          assert.ok(unit, `${ticker} ${lesson} ${step.id}: a cut never changes the scale`);
          close(source.from + source.amount, item.from + item.amount, `${ticker} lesson ${lesson} ${step.id}: ${item.id} ends where the strip ended`);
        }
      });
    }
  }
});

test("nothing is drawn as an amount when the figure is not available", () => {
  const plan = plansFor("AAPL")[5];
  const compare = plan.steps.find((step) => step.id === "compare").scene;
  const walmart = compare.items.find((item) => item.id === "WMT");
  assert.equal(walmart.kind, "unchecked");
  assert.equal("amount" in walmart, false);
  for (const size of sizes.slice(0, 4)) {
    const { geo, boxes } = layoutScene(compare, size);
    assert.equal(boxes.get("WMT").x, geo.left);
    assert.ok(boxes.get("WMT").w <= 96, "short, so it never looks like an amount");
  }
});

test("an amount under one pixel is still drawn one pixel wide", () => {
  const scene = { unit: "billions", ...scaleFor(1_000_000_000_000), rows: 1, items: [{ kind: "strip", id: "a", row: 0, from: 0, amount: 1, ev: "reported" }] };
  assert.equal(layoutScene(scene, sizes[2]).boxes.get("a").w, 1);
});

test("the ruler covers every strip, in even steps that never crowd", () => {
  for (const largest of [1, 8.98, 132_175_000_000, 478_834_000_000, 713_163_000_000, 4_359_654_600_000]) {
    const scale = scaleFor(largest);
    assert.ok(scale.max >= largest);
    close(scale.step / scale.minor, 5, "five fine lines in each step");
    const scene = { unit: "billions", ...scale, rows: 1, items: [] };
    for (const size of sizes.slice(0, 5)) {
      const geo = measureScene(scene, size);
      const marks = rulerMarks(scene, geo);
      assert.equal(marks[0], 0);
      for (let index = 1; index < marks.length; index += 1) assert.ok((marks[index] - marks[index - 1]) * geo.scale >= 58);
    }
  }
});

test("a sound scene says nothing; a wrong one says what is wrong", () => {
  const strip = { kind: "strip", id: "a", row: 0, from: 0, amount: 10, ev: "reported" };
  const scene = { unit: "dollars", max: 20, step: 10, minor: 5, rows: 1 };
  assert.deepEqual(sceneProblems({ ...scene, items: [strip] }), []);
  assert.equal(sceneProblems({ ...scene, items: [strip, strip] }).length, 1);
  assert.equal(sceneProblems({ ...scene, items: [{ ...strip, amount: -1 }] }).length, 1);
  assert.equal(sceneProblems({ ...scene, items: [{ ...strip, amount: Number.NaN }] }).length, 1);
  assert.equal(sceneProblems({ ...scene, items: [{ ...strip, amount: 30 }] }).length, 1);
  assert.equal(sceneProblems({ ...scene, items: [{ ...strip, from: 5, cut: { of: "b", at: 6 } }] }).length, 1);
});

test("a label goes inside, then wraps, then beside, then below, and keeps the figure to the end", () => {
  const strip = { x: 100, y: 0, w: 200, h: 80 };
  const ask = (more) => placeLabel({ nameWidth: 100, valueWidth: 60, strip, free: { left: 0, right: 0 }, belowFree: () => false, padding: 20, ...more });
  assert.deepEqual(ask({}), { place: "inside", wrap: false, valueOnly: false, inline: false });
  assert.equal(ask({ nameWidth: 250 }).wrap, true);
  const thin = { ...strip, w: 20 };
  assert.equal(ask({ strip: thin, free: { left: 0, right: 300 } }).place, "right");
  assert.equal(ask({ strip: thin, free: { left: 300, right: 0 } }).place, "left");
  assert.equal(ask({ strip: thin, belowFree: () => true }).place, "below");
  assert.deepEqual(ask({ strip: thin, free: { left: 0, right: 90 } }), { place: "right", wrap: false, valueOnly: true, inline: false });
  assert.equal(ask({ fixed: "above" }).place, "above");
  assert.deepEqual(ask({ strip: thin, belowFree: (width, lines) => lines === 2 && width === 100 }), { place: "below", wrap: false, valueOnly: false, inline: false }, "name over figure");
  assert.equal(ask({ strip: thin }).lost, true);
  const narrow = { ...strip, w: 90, h: 40 };
  assert.equal(ask({ strip: narrow, belowFree: () => true }).place, "below");
  assert.deepEqual(ask({ strip: narrow, belowFree: () => true, brief: true }), { place: "inside", wrap: false, valueOnly: true, inline: false }, "makes room for a label that had none");
});

test("on a low phone desk, words under the last row keep their room", () => {
  const items = [{ kind: "strip", id: "s", row: 0, from: 0, amount: 10, ev: "reported" }, { kind: "caption", id: "c", row: 0, at: 0, place: "under" }];
  const { boxes } = layoutScene({ unit: "billions", max: 10, step: 5, minor: 1, rows: 1, items }, { width: 288, height: 120 });
  const words = boxes.get("c");
  assert.ok(words.y + words.h <= 120);
});

test("free space beside a strip stops at other paper and at the edge of the stage", () => {
  const strip = { x: 100, y: 0, w: 50, h: 40 };
  assert.deepEqual(freeBeside(strip, [], 400), { left: 100, right: 250 });
  assert.deepEqual(freeBeside(strip, [{ x: 200, y: 0, w: 20, h: 40 }], 400), { left: 100, right: 50 });
  assert.deepEqual(freeBeside(strip, [{ x: 0, y: 0, w: 60, h: 40 }], 400), { left: 40, right: 250 });
  assert.deepEqual(freeBeside(strip, [{ x: 200, y: 60, w: 20, h: 40 }], 400), { left: 100, right: 250 }, "another row does not count");
});
