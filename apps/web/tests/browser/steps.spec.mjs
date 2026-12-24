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
test.use({ deviceScaleFactor: 1 });

const still = (page) => page.emulateMedia({ reducedMotion: "reduce" });
/** The desk has measured itself for this size, and drawn. */
const settled = (page) => page.evaluate(() => new Promise((done) => {
  let frames = 5;
  const next = () => (frames-- ? requestAnimationFrame(next) : done());
  document.fonts.ready.then(next);
}));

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
        await settled(page);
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
  await playLesson(page, async (step) => {
    if (step !== "check" || !(await action(page).getAttribute("aria-disabled"))) return;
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
