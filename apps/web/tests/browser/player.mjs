/* Presses its way through a lesson the way a reader does. */

import { lessonCatalog } from "../../src/lib/lesson-catalog.ts";

export const lessonHref = (id, slug) => `/learn/company-analysis/${id}${slug && slug !== "aapl" ? `?company=${slug}` : ""}`;

const appleOnly = ["profit", "net-profit-margin", "three-statements-connect", "capstone"];
const cashLessons = ["operating-cash-flow", "investing-financing-cash-flow", "free-cash-flow"];

/** Every lesson with every company it offers: [lesson id, company slug]. */
export const everyLesson = lessonCatalog.flatMap(({ id }) =>
  (appleOnly.includes(id) ? ["aapl"] : cashLessons.includes(id) ? ["aapl", "msft"] : ["aapl", "msft", "wmt"]).map((slug) => [id, slug]),
);

export const card = (page) => page.locator("[data-lesson-card]");
export const action = (page) => card(page).locator("[data-action]");
export const stepId = (page) => card(page).locator("[data-step]").getAttribute("data-step");

/** Does what the step asks for, so its button works. Says whether there was anything to do. */
export async function answer(page) {
  const step = await stepId(page);
  const choices = card(page).locator("button[aria-pressed]");
  if (step?.startsWith("line-")) {
    if (step === "line-5") await card(page).getByRole("slider").fill("250");
    // Lines 1 and 2 take a view with a comparison, the others "Not sure".
    const index = Number(step.at(-1)) - 1;
    const choice = choices.nth(Math.min(index, 2));
    // Lesson 15 keeps its draft; pressing a chosen answer again would take it back.
    if ((await choice.getAttribute("aria-pressed")) !== "true") await choice.click();
    if (index < 2) await card(page).getByLabel("Compared with what?").fill("Microsoft");
    return true;
  }
  if (step === "finish") {
    await card(page).locator("textarea").fill("When the borrowings are due");
    await card(page).getByRole("checkbox").check();
    return true;
  }
  if (!(await action(page).getAttribute("aria-disabled"))) return false;
  for (let index = 0; index < (await choices.count()) && (await action(page).getAttribute("aria-disabled")); index += 1) await choices.nth(index).click();
  return true;
}

/** Answers a check question wrongly, so its explanation comes up. Says whether there was one. */
export async function answerWrong(page) {
  if ((await stepId(page)) !== "check") return false;
  const answers = card(page).getByRole("group", { name: "Answers" }).getByRole("button");
  for (let index = 0; index < (await answers.count()); index += 1) {
    await answers.nth(index).click();
    if (await action(page).getAttribute("aria-disabled")) return true;
  }
  throw new Error("Every answer is right.");
}

/** Calls `look` on every step, after a wrong answer, and once the step is answered. Stops on the last one. */
export async function playLesson(page, look = async () => {}) {
  for (let count = 0; count < 12; count += 1) {
    const step = await stepId(page);
    await look(step);
    if (!(await action(page).count())) return;
    if (await answerWrong(page)) await look(step, "wrong");
    if (await answer(page)) await look(step, "answered");
    await action(page).click();
    await page.waitForFunction((before) => document.querySelector("[data-lesson-card] [data-step]")?.getAttribute("data-step") !== before, step);
  }
  throw new Error("The lesson never reached its last step.");
}

/** Everything wrong with how the desk and the card look right now. Runs in the page. */
export function layoutProblems() {
  const problems = [];
  const stage = document.querySelector("[data-stage]");
  const lesson = document.querySelector("[data-lesson-card]");
  if (!stage || !lesson) return ["no desk"];
  const desk = stage.getBoundingClientRect();
  const texts = [];
  const walker = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const parent = node.parentElement;
    if (!node.data.trim() || parent.closest("[data-leaving], [popover], svg, .sr-only")) continue;
    if (!parent.checkVisibility({ visibilityProperty: true })) continue;
    if (Number(getComputedStyle(parent.closest("[data-item]") ?? parent).opacity) < 0.1) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const box of range.getClientRects()) {
      if (box.width < 2) continue;
      // A line box is taller than its letters.
      const spare = box.height * 0.17;
      texts.push({
        text: node.data.trim(), left: box.left, right: box.right, top: box.top + spare, bottom: box.bottom - spare,
        item: parent.closest("[data-item]")?.dataset.item ?? "ruler", size: parseFloat(getComputedStyle(parent).fontSize),
        outside: Boolean(parent.closest("[data-label]:not([data-place='inside'])")),
      });
    }
  }
  const strips = [...stage.querySelectorAll("[data-item]:not([data-leaving])")]
    .filter((item) => ["strip", "unchecked", "waiting"].includes(item.dataset.kind))
    .map((item) => ({ item: item.dataset.item, ...["left", "right", "top", "bottom"].reduce((box, side) => ({ ...box, [side]: item.getBoundingClientRect()[side] }), {}) }));
  // The checkup sheet is a page of running text: only its size and width matter.
  const onSheet = (text) => text.item === "report:report";
  for (const [index, a] of texts.entries()) {
    if (a.left < -1 || a.right > document.documentElement.clientWidth + 1 || (!onSheet(a) && a.bottom > desk.bottom + 2)) problems.push(`off the desk: ${a.text}`);
    if (a.size < 13) problems.push(`${a.size}px text: ${a.text}`);
    // A label that stands beside its own strip must not read as the label of another one.
    if (a.outside) {
      for (const strip of strips) {
        if (strip.item === a.item) continue;
        const high = Math.min(a.bottom, strip.bottom) - Math.max(a.top, strip.top);
        const between = Math.max(strip.left - a.right, a.left - strip.right);
        if (high > 3 && between < 12) problems.push(`"${a.text}" (${a.item}) is ${Math.round(between)}px from ${strip.item}`);
      }
    }
    for (const b of texts.slice(index + 1)) {
      if (onSheet(a) && onSheet(b)) continue;
      const wide = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const high = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (wide > 2 && high > 5) problems.push(`"${a.text}" lies over "${b.text}"`);
    }
  }
  if (document.documentElement.scrollWidth > document.documentElement.clientWidth) problems.push("the page scrolls sideways");
  if (desk.height < 113) problems.push(`the desk is only ${Math.round(desk.height)}px high`);
  // The whole checkup sheet comes first on a phone, and its card after it: go down to the card to look for the button.
  const from = scrollY;
  if (lesson.closest("[data-long]") && innerWidth < 900) lesson.scrollIntoView({ block: "end", behavior: "instant" });
  const button = (lesson.querySelector("[data-action]") ?? [...lesson.querySelectorAll("a[href]")].at(-1)).getBoundingClientRect();
  if (button.top < 0 || button.bottom > innerHeight + 1) problems.push(`the button is out of sight (${Math.round(button.top)} to ${Math.round(button.bottom)} of ${innerHeight})`);
  // A long card may scroll on a small phone, but nothing the reader has to use may start out hidden.
  const foot = (lesson.querySelector("[data-action]") ?? lesson).getBoundingClientRect();
  for (const control of lesson.querySelectorAll("button[aria-pressed], input, textarea")) {
    const box = control.getBoundingClientRect();
    if (lesson.querySelector("[data-action]") && box.bottom > foot.top + 1) problems.push(`"${control.innerText || control.type}" is hidden behind the button`);
  }
  scrollTo({ top: from, behavior: "instant" });
  return [...new Set(problems)];
}
