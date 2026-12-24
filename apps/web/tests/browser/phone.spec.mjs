/* What readers do on a phone (390 × 844, touch). Waits are always for a state,
   never for a fixed time, and nothing here measures speed. */

import { api, chart, expect, expectStep, hydrated, open, playThroughAndReplay, test } from "./fixtures.mjs";
import { lessonCatalog } from "../../src/lib/lesson-catalog.ts";

const lesson = (id) => `/learn/company-analysis/${id}`;
const storage = (page) =>
  page.evaluate(() => JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage)]));

test("home: the chart starts on scroll, Next reaches the end, Replay goes back to step 1", async ({ page }) => {
  // A shorter screen, so the chart is clearly below the fold until we scroll to it.
  await page.setViewportSize({ width: 390, height: 600 });
  await open(page, "/");
  await expect(chart(page)).toHaveAttribute("data-play", "pending");
  await playThroughAndReplay(page);
});

test("home: tapping the chart draws no focus box", async ({ page }) => {
  await open(page, "/");
  await chart(page).evaluate((node) => node.scrollIntoView({ block: "center" }));
  await expectStep(page, "playing", 1);
  await chart(page).tap();
  // The tap was handled: it skips to the end.
  await expectStep(page, "done", 3);
  await expect(chart(page)).toHaveCSS("outline-style", "none");
  await expect(chart(page)).toHaveCSS("-webkit-tap-highlight-color", "rgba(0, 0, 0, 0)");
});

test("lesson 2: switching company changes the number, the fiscal year and the URL together", async ({ page }) => {
  await open(page, lesson("revenue"));
  const number = page.locator("[data-count]");
  // The last part is the number on screen; the one before it only holds the width.
  const shown = number.locator("[aria-hidden]").last();
  await expect(number).toHaveAttribute("data-count", "done");
  await page.evaluate(() => {
    window.sameDocument = true;
  });

  for (const ticker of ["msft", "wmt", "aapl"]) {
    const { company, series } = await api(`/${ticker}/overview`);
    const latest = series.at(-1);
    await page
      .getByRole("navigation", { name: "Choose a company" })
      .getByRole("link", { name: ticker.toUpperCase() })
      .tap();
    await expect(shown).toHaveText(`$${(latest.value / 1e9).toFixed(1)}B`);
    await expect(page.getByText(`${company.name} reported · FY${latest.fiscalYear}`).first()).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`\\?company=${ticker}$`));
  }
  // Changed in place, not by loading a new page.
  expect(await page.evaluate(() => window.sameDocument)).toBe(true);
});

test("lesson 5: the answer is hidden until the reveal, and the guess is never saved", async ({ page }) => {
  const { companies } = await api("");
  const { reviewedFiscalYear } = companies.find((company) => company.ticker === "AAPL");
  const { statement } = await api(`/aapl/income-statements/${reviewedFiscalYear}`);
  const amount = (id) => statement.lines.find((line) => line.id === id).value;
  const answer = ((amount("net-income") / amount("total-net-sales")) * 100).toFixed(1);
  const main = page.locator("main");
  const visibleText = () => main.evaluate((node) => node.innerText);

  await open(page, lesson("net-profit-margin"));
  expect(await visibleText()).not.toContain(answer);
  const before = await storage(page);

  await page.getByRole("slider").fill("37");
  await page.getByRole("button", { name: "Reveal", exact: true }).tap();
  await expect(main).toContainText("You guessed $37");
  await expect(main.getByText(`Apple kept $${answer}`)).toBeVisible();
  expect(await storage(page)).toBe(before);

  await page.reload();
  await hydrated(page);
  await expect(page.getByRole("button", { name: "Reveal", exact: true })).toBeDisabled();
  await expect(page.getByRole("slider")).toHaveValue("50");
  expect(await visibleText()).not.toContain(answer);
});

test("lesson 7: Next reaches the end and Replay goes back to step 1", async ({ page }) => {
  await open(page, lesson("investing-financing-cash-flow"));
  await playThroughAndReplay(page);
});

test("lesson 7: Microsoft's exchange-rate line gets its own step and bar, and the four reach the reported change", async ({ page }) => {
  const { companies } = await api("");
  const { slug, reviewedFiscalYear } = companies.find((company) => company.ticker === "MSFT");
  const { statement } = await api(`/${slug}/cash-flow-statements/${reviewedFiscalYear}`);
  const billions = (value) => `${value < 0 ? "−" : "+"}$${(Math.abs(value) / 1e9).toFixed(1)}B`;
  const { exchangeRateEffect, netChange } = statement.cashMovement;

  await open(page, `${lesson("investing-financing-cash-flow")}?company=${slug}`);
  await playThroughAndReplay(page, 4);
  await expect(chart(page).locator("svg rect")).toHaveCount(5);
  const story = page.locator("main");
  await expect(story).toContainText(
    `Exchange rates changed the dollar value of cash held in other currencies by ${billions(exchangeRateEffect.value)}`,
  );
  await expect(story).toContainText(`the same as the change in cash Microsoft`);
  await expect(story).toContainText(billions(netChange.value));
});

test("lessons 6-8: the checkup line stays Apple's when Microsoft is chosen", async ({ page }) => {
  for (const slug of ["operating-cash-flow", "investing-financing-cash-flow", "free-cash-flow"]) {
    const sayLine = page.locator("section", { has: page.getByText("Your checkup is about Apple") }).last();
    await open(page, `${lesson(slug)}?company=msft`);
    await expect(sayLine).toContainText(/Apple’s/);
    await expect(sayLine).not.toContainText("Microsoft");
    // The same sentence, word for word, as on Apple's page.
    const sentence = page.locator('[class*="saySentence"]');
    const withMicrosoft = await sentence.innerText();
    await open(page, lesson(slug));
    expect(await sentence.innerText()).toBe(withMicrosoft);
  }
});

test("lesson 7: the words and the bar agree on which way investing cash moved", async ({ page }) => {
  const { companies } = await api("");
  const { reviewedFiscalYear } = companies.find((company) => company.ticker === "AAPL");
  const { statement } = await api(`/aapl/cash-flow-statements/${reviewedFiscalYear}`);
  const investing = statement.sections.find((section) => section.id === "investing").lines.at(-1).value;
  // Apple's newest reviewed year is a net outflow; an inflow would need new wording checks here.
  expect(investing).toBeLessThan(0);
  const amount = `$${(Math.abs(investing) / 1e9).toFixed(1)}B`;

  await open(page, lesson("investing-financing-cash-flow"));
  const story = page.locator("main");
  await expect(story).toContainText(`Investing activities used ${amount}`);
  await expect(story).toContainText(`investing activities used ${amount}`);
  await expect(story).not.toContainText("this bar goes up");

  const bars = chart(page).locator("svg rect");
  const edge = async (index) => {
    const top = Number(await bars.nth(index).getAttribute("y"));
    return { top, bottom: top + Number(await bars.nth(index).getAttribute("height")) };
  };
  const [operating, investingBar] = [await edge(0), await edge(1)];
  // It hangs down from the level operating cash reached, instead of rising above it.
  expect(investingBar.top).toBeCloseTo(operating.top, 3);
  expect(investingBar.bottom).toBeGreaterThan(operating.top);
});

test("dark mode stays on after a reload", async ({ page }) => {
  await open(page, "/");
  const html = page.locator("html");
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await expect(html).toHaveAttribute("data-theme", "light");
  const light = await background();

  await page.getByRole("button", { name: "Display" }).tap();
  await page.getByRole("radio", { name: "Dark" }).tap();
  await expect(html).toHaveAttribute("data-theme", "dark");

  await page.reload();
  await hydrated(page);
  await expect(html).toHaveAttribute("data-theme", "dark");
  expect(await background()).not.toBe(light);
});

for (const source of ["the site's switch", "the device setting"]) {
  test(`reduced motion from ${source}: home shows the finished chart and every step`, async ({ page }) => {
    if (source === "the device setting") await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, "/");
    if (source === "the site's switch") {
      await page.getByRole("button", { name: "Display" }).tap();
      await page.getByRole("switch", { name: "Reduce motion" }).tap();
      await page.reload();
      await hydrated(page);
    }
    await expect(page.locator("html")).toHaveAttribute("data-motion", "reduce");
    await expectStep(page, "done", 3);
    await expect(page.getByRole("button", { name: "Next", exact: true })).toHaveCount(0);
    const steps = page.locator("ol[aria-live] > li").filter({ visible: true });
    await expect(steps).toHaveCount(3);
    for (const step of await steps.all()) await expect(step).toHaveCSS("opacity", "1");
  });
}

test("opening pages never writes learning progress", async ({ page }) => {
  test.setTimeout(60_000);
  for (const path of ["/", "/learn", "/explore", "/company/aapl", ...lessonCatalog.map(({ href }) => href)]) {
    await open(page, path);
    expect(await page.evaluate(() => localStorage.getItem("finpath.learning-progress")), path).toBeNull();
  }
});
