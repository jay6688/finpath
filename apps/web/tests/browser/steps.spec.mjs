/* Every step of every lesson, for every company it offers, at four sizes. */

import { expect, open, test } from "./fixtures.mjs";
import { action, answer, card, everyLesson, layoutProblems, lessonHref, playLesson, stepId } from "./player.mjs";
import { lessonCatalog } from "../../src/lib/lesson-catalog.ts";

const sizes = [
  [1440, 860],
  [390, 664],
  [360, 640],
  [320, 640],
];

// Sizes are in CSS pixels, so drawing three times as many would only make this slow.
// The same for a copy of the whole page with every action: these tests look at each step many times.
test.use({ deviceScaleFactor: 1, trace: { mode: "retain-on-failure", snapshots: false, screenshots: false } });

const still = (page) => page.emulateMedia({ reducedMotion: "reduce" });
/** The desk has measured itself for this size, and drawn. `fromTop`: look from the top of the page. */
const settled = (page, fromTop = false) => page.evaluate((top) => new Promise((done) => {
  if (top) scrollTo({ top: 0, behavior: "instant" });
  let frames = 5;
  const next = () => (frames-- ? requestAnimationFrame(next) : done());
  document.fonts.ready.then(next);
}), fromTop);

for (const [id, slug] of everyLesson) {
  test(`${id} (${slug}): every step fits at every size, and the button is always in sight`, async ({ page }) => {
    test.setTimeout(90_000);
    await still(page);
    await open(page, lessonHref(id, slug));
    await page.locator("[data-stage][data-ready]").waitFor();
    const found = [];
    await playLesson(page, async (step) => {
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        await settled(page, true);
        for (const problem of await page.evaluate(layoutProblems)) found.push(`${step} at ${width}x${height}: ${problem}`);
      }
    });
    expect([...new Set(found)]).toEqual([]);
  });
}

test("quick pressing through all fifteen lessons, with motion on, always arrives", async ({ page }) => {
  test.setTimeout(120_000);
  for (const { id } of lessonCatalog) {
    await open(page, lessonHref(id));
    // No waiting for paper: press again as soon as the button allows it.
    for (let count = 0; count < 12 && (await action(page).count()); count += 1) {
      await answer(page);
      await action(page).click({ force: true, noWaitAfter: true });
    }
    await expect(action(page), id).toHaveCount(0);
    // Once the paper lies still, nothing is left over from the skipped movements.
    await expect(page.locator("[data-stage][data-cutting], [data-stage] [data-leaving]"), id).toHaveCount(0);
    await page.waitForFunction(() => document.querySelector("[data-stage]").getAnimations({ subtree: true }).every((item) => item.playState === "finished"));
    expect(await page.evaluate(layoutProblems), id).toEqual([]);
  }
});

for (const [id, slug] of everyLesson.filter(([lesson]) => ["revenue-growth", "profit", "operating-cash-flow", "investing-financing-cash-flow", "free-cash-flow", "balance-sheet", "eps-and-share-count"].includes(lesson))) {
  test(`${id} (${slug}): each guess is told back once and plainly, and "Just show me" says nothing about it`, async ({ page }) => {
    await still(page);
    await open(page, lessonHref(id, slug));
    const choices = card(page).getByRole("group", { name: "Your guess" }).getByRole("button");
    const words = await choices.allInnerTexts();
    expect(words.length).toBeGreaterThan(1);

    /** What the card says after the guess, until its check question. */
    const told = async (start) => {
      const step = await stepId(page);
      await start();
      await expect(card(page).locator("[data-step]")).not.toHaveAttribute("data-step", step);
      const said = [];
      while ((await stepId(page)) !== "check") {
        said.push(...((await card(page).locator("[data-step]").innerText()).match(/You guessed (?:that|“[^”]*”)\./g) ?? []));
        const now = await stepId(page);
        await action(page).click();
        await expect(card(page).locator("[data-step]")).not.toHaveAttribute("data-step", now);
      }
      while (await card(page).getByRole("button", { name: "Back", exact: true }).count()) await card(page).getByRole("button", { name: "Back", exact: true }).click();
      return said;
    };

    const answers = [];
    for (const [index, choice] of words.entries()) {
      const said = await told(async () => {
        await choices.nth(index).click();
        await action(page).click();
      });
      expect(said, choice).toHaveLength(1);
      answers.push(said[0]);
      if (said[0] !== "You guessed that.") expect(said[0].toLowerCase()).toBe(`you guessed “${choice.toLowerCase()}”.`);
    }
    expect(answers.filter((said) => said === "You guessed that.").length).toBeLessThanOrEqual(1);
    expect(await told(() => card(page).getByRole("button", { name: "Just show me" }).click())).toEqual([]);
  });
}

test("a wrong check answer explains itself and does not let the lesson end; the right one does", async ({ page }) => {
  await still(page);
  await open(page, lessonHref("profit"));
  await playLesson(page, async (step, after) => {
    if (step !== "check" || after) return;
    expect(await action(page).getAttribute("aria-disabled")).toBe("true");
    // The button looks off, but a press still says why.
    await action(page).click({ force: true });
    await expect(card(page).getByText("Pick an answer first.")).toBeVisible();
    const choices = card(page).getByRole("group", { name: "Answers" }).getByRole("button");
    let wrong = 0;
    for (let index = 0; index < (await choices.count()); index += 1) {
      await choices.nth(index).click();
      if (!(await action(page).getAttribute("aria-disabled"))) continue;
      wrong += 1;
      await action(page).click({ force: true });
      expect(await stepId(page)).toBe("check");
      expect(await page.evaluate(() => localStorage.getItem("finpath.learning-progress"))).toBeNull();
    }
    expect(wrong).toBe((await choices.count()) - 1);
  });
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("finpath.learning-progress"))?.exploredConceptIds)).toEqual(["profit"]);
});

test("lesson 15 at 412x740: the card's first words show under the sheet, and the button waits at the end of the card", async ({ page }) => {
  await still(page);
  await page.setViewportSize({ width: 412, height: 740 });
  await open(page, lessonHref("capstone"));
  await page.locator("[data-stage][data-ready]").waitFor();
  const firstWords = { finish: "One last look before you tear it off.", say: "That is your checkup." };
  const seen = [];
  await playLesson(page, async (step, after) => {
    if (after) return;
    await settled(page);
    const got = await page.evaluate(() => {
      const words = document.querySelector("[data-lesson-card] [data-step] p");
      const { left, right, top, bottom } = words.getBoundingClientRect();
      const foot = document.querySelector("[data-foot]");
      // What a finger would hit there: the words themselves, not something on top of them.
      const onTop = [top + 3, bottom - 3].every((y) => words.contains(document.elementFromPoint((left + right) / 2, y)));
      return { text: words.innerText, scrollY, top, bottom, onTop, foot: getComputedStyle(foot).position, footTop: foot.getBoundingClientRect().top, sheet: document.querySelector("[data-kind='report']").getBoundingClientRect().bottom };
    });
    // Every other step keeps the button at the bottom of the screen.
    if (!firstWords[step]) return expect(got.foot, step).toBe("sticky");
    seen.push(step);
    expect(got.text, step).toContain(firstWords[step]);
    expect(got.foot, step).toBe("static");
    expect(got.scrollY, step).toBe(0);
    expect(got.top, step).toBeGreaterThan(got.sheet);
    expect(got.bottom, step).toBeLessThanOrEqual(740);
    expect(got.onTop, step).toBe(true);
    expect(got.footTop, step).toBeGreaterThanOrEqual(got.bottom);
  });
  expect(seen).toEqual(["finish", "say"]);
});

/** The desk and every word on it, measured from the top of the desk. */
const deskNow = (page) => page.evaluate(() => {
  const stage = document.querySelector("[data-stage]");
  const { top, left, height } = stage.getBoundingClientRect();
  const round = (value) => Math.round(value * 2) / 2;
  return {
    height: round(height),
    labels: [...stage.querySelectorAll("[data-item]")].flatMap((item) => [item, ...item.querySelectorAll("[data-label]")]).map((node) => {
      const box = node.getBoundingClientRect();
      return [node.dataset.item ?? node.dataset.place, round(box.left - left), round(box.top - top), round(box.width), round(box.height)].join(" ");
    }),
  };
});

for (const [id, slug] of everyLesson.filter(([lesson]) => lesson !== "capstone")) {
  test(`${id} (${slug}): on a phone, an answer makes the page longer and leaves the desk alone`, async ({ page }) => {
    test.setTimeout(60_000);
    await still(page);
    for (const [width, height] of sizes.slice(1)) {
      await page.setViewportSize({ width, height });
      await open(page, lessonHref(id, slug));
      await page.locator("[data-stage][data-ready]").waitFor();
      await settled(page);
      let before;
      const looks = [];
      await playLesson(page, async (step, after) => {
        if (step !== "check") return;
        await settled(page);
        const desk = await deskNow(page);
        if (!after) before = desk;
        else {
          looks.push(after);
          expect(desk, `${after} at ${width}x${height}`).toEqual(before);
          // The explanation is on screen, above the button, and nothing scrolls inside the card.
          const reply = await card(page).locator("[data-reply]").boundingBox();
          const foot = await card(page).locator("[data-foot]").boundingBox();
          expect(reply.height).toBeGreaterThan(10);
          expect(reply.y).toBeGreaterThan(0);
          expect(reply.y + reply.height).toBeLessThanOrEqual(foot.y + 1);
          expect(foot.y + foot.height).toBeLessThanOrEqual(height + 1);
          expect(await card(page).evaluate((node) => node.scrollHeight - node.clientHeight)).toBeLessThanOrEqual(1);
        }
      });
      expect(looks).toEqual(["wrong", "answered"]);
      expect(await page.evaluate(() => scrollY)).toBe(0);
    }
  });
}

for (const [width, height] of [[390, 664], [320, 640], [768, 1024]]) {
  test(`lesson 15 at ${width}x${height}: the last two steps show the whole sheet at reading size, from its top`, async ({ page }) => {
    test.setTimeout(60_000);
    await still(page);
    await page.setViewportSize({ width, height });
    await open(page, lessonHref("capstone"));
    await page.locator("[data-stage][data-ready]").waitFor();
    const seen = [];
    await playLesson(page, async (step, after) => {
      if (after || !["finish", "say"].includes(step)) return;
      seen.push(step);
      await settled(page);
      const got = await page.evaluate(() => {
        const stage = document.querySelector("[data-stage]");
        const sheet = stage.querySelector("[data-kind='report']");
        const paper = sheet.getBoundingClientRect();
        const cardBox = document.querySelector("[data-lesson-card]").getBoundingClientRect();
        const lines = [...sheet.querySelectorAll("[data-line]")];
        const sizes = [];
        const walker = document.createTreeWalker(sheet, NodeFilter.SHOW_TEXT);
        // The size on screen: a sheet that is scaled down has smaller letters than its CSS says.
        const scale = paper.width / sheet.offsetWidth;
        while (walker.nextNode()) if (walker.currentNode.data.trim() && walker.currentNode.parentElement.checkVisibility({ visibilityProperty: true })) sizes.push(parseFloat(getComputedStyle(walker.currentNode.parentElement).fontSize) * Math.min(1, scale));
        const inner = [...document.querySelectorAll("[data-stage-space], [data-stage-space] *, [data-lesson-card]")].filter((node) => ["auto", "scroll"].includes(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight + 1);
        return {
          scrollY, smallest: Math.min(...sizes), lines: lines.length, hidden: lines.filter((line) => !line.checkVisibility() || line.getBoundingClientRect().height < 10).length,
          top: paper.top, bottom: paper.bottom, left: paper.left, right: paper.right, width: paper.width, cardTop: cardBox.top, stageBottom: stage.getBoundingClientRect().bottom,
          inner: inner.length, sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });
      expect(got.scrollY, step).toBe(0);
      expect(got.top, step).toBeGreaterThan(0);
      expect(got.top, step).toBeLessThan(120);
      expect(got.smallest, step).toBeGreaterThanOrEqual(13);
      expect([got.lines, got.hidden], step).toEqual([5, 0]);
      expect(got.bottom, step).toBeLessThanOrEqual(got.stageBottom + 1);
      expect(got.cardTop, step).toBeGreaterThanOrEqual(got.bottom);
      expect(got.cardTop - got.bottom, step).toBeLessThan(60);
      expect(got.left, step).toBeGreaterThanOrEqual(0);
      expect(got.right, step).toBeLessThanOrEqual(width);
      if (width < 560) expect(got.width, step).toBeGreaterThan(width * 0.8);
      expect([got.inner, got.sideways], step).toEqual([0, 0]);
    });
    expect(seen).toEqual(["finish", "say"]);
    // Going back to one line at a time: the desk and the card share one screen again.
    await card(page).getByRole("button", { name: "Back", exact: true }).click();
    await card(page).getByRole("button", { name: "Back", exact: true }).click();
    await settled(page);
    expect(await stepId(page)).toBe("line-5");
    expect(await page.evaluate(layoutProblems)).toEqual([]);
  });
}
