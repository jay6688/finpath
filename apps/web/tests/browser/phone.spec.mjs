/* What readers do on a phone (390 × 844, touch). Waits are always for a state,
   never for a fixed time, and nothing here measures speed. */

import { api, expect, hydrated, open, test } from "./fixtures.mjs";
import { action, answer, card, playLesson, stepId } from "./player.mjs";
import { lessonCatalog } from "../../src/lib/lesson-catalog.ts";

const lesson = (id) => `/learn/company-analysis/${id}`;
const storage = (page) =>
  page.evaluate(() => JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage)]));

test.describe("Home's roll of paper", () => {
  // CI has no graphics card, so the processor draws the 3D. Three times as many pixels would only make it slow:
  // what is checked here is where the words are and that the roll is drawn.
  test.use({ deviceScaleFactor: 1 });
  test.setTimeout(90_000);

  test("home: scrolling unrolls the year, and the words over it follow", async ({ page }) => {
    const said = [];
    page.on("console", (message) => said.push(message.text()));
    await open(page, "/");
    const year = page.getByRole("region", { name: "Apple’s year on one roll of paper" });
    // "flat" means the drawing failed; the page says why in the console.
    await expect.poll(async () => ((await year.getAttribute("data-look")) === "flat" ? `flat: ${said.join(" | ")}` : await year.getAttribute("data-drawn")), { timeout: 20_000 }).toBe("true");
    const words = year.locator("[data-words]");
    const { series } = await api("/aapl/overview");
    const shown = [
      [0, "Learn to read a company’s money."],
      [0.5, `$${(series.at(-1).value / 1e9).toFixed(1)}B`],
      [1, "In lesson 4 you make these cuts yourself."],
    ];
    for (const [index, [progress, text]] of shown.entries()) {
      await year.evaluate((node, share) => scrollTo({ top: (node.offsetHeight - innerHeight) * share, behavior: "instant" }), progress);
      await expect(words.nth(index)).toHaveAttribute("data-on", "true");
      await expect(words.nth(index)).toContainText(text);
      await expect(words.nth(index)).toBeInViewport();
    }
  });

  test("home: the roll is drawn on a phone without Arial or Times, as on Android", async ({ page }) => {
    let replaced = 0;
    await page.route(/\.css(\?|$)/, async (route) => {
      const response = await route.fetch();
      const css = (await response.text()).replace(/local\([^)]*\)/g, () => {
        replaced += 1;
        return 'local("A Font Nobody Has")';
      });
      await route.fulfill({ response, body: css });
    });
    await open(page, "/");
    await expect(page.getByRole("region", { name: "Apple’s year on one roll of paper" })).toHaveAttribute("data-drawn", "true", { timeout: 20_000 });
    expect(replaced).toBeGreaterThan(0);
  });
});

test("home: “Try one now” is lesson 5's question, and playing it finishes nothing", async ({ page }) => {
  await open(page, "/");
  await expect(card(page)).toContainText("Try one now");
  await playLesson(page);
  await expect(card(page).getByRole("link", { name: "Do the whole lesson" })).toHaveAttribute("href", lesson("net-profit-margin"));
  expect(await page.evaluate(() => localStorage.getItem("finpath.learning-progress"))).toBeNull();
});

test("lesson 2: switching company changes the figure, the fiscal year and the URL together, and keeps the step", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, lesson("revenue"));
  await answer(page);
  await action(page).tap();
  await expect(card(page).locator("[data-step]")).not.toHaveAttribute("data-step", "start");
  const step = await stepId(page);
  await page.evaluate(() => {
    window.sameDocument = true;
  });

  for (const ticker of ["wmt", "aapl", "msft"]) {
    const { company, series } = await api(`/${ticker}/overview`);
    const latest = series.at(-1);
    const billions = `$${(latest.value / 1e9).toFixed(1)}B`;
    await page.getByRole("navigation", { name: "Choose a company" }).getByRole("link", { name: company.name.split(/[ ,]/u)[0] }).tap();
    // Only the chosen company's receipt is on the page.
    const receipt = page.locator("table", { has: page.locator("caption", { hasText: "How we got" }) }).filter({ visible: true });
    await expect(receipt).toHaveCount(1);
    await expect(receipt).toContainText(`How we got ${billions}`);
    await expect(receipt).toContainText(`${latest.value.toLocaleString("en-US")}`);
    await expect(page.getByText(`${company.name} · FY${latest.fiscalYear} ·`).filter({ visible: true }).first()).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`\\?company=${ticker}$`));
    expect(await stepId(page)).toBe(step);
  }
  // The last sentence is about the company that was chosen on the way.
  await playLesson(page);
  const { series } = await api("/msft/overview");
  await expect(card(page).locator("[data-step]")).toContainText(`In FY${series.at(-1).fiscalYear}, Microsoft took in $${(series.at(-1).value / 1e9).toFixed(1)}B`);
  // Changed in place, not by loading a new page.
  expect(await page.evaluate(() => window.sameDocument)).toBe(true);
});

test("lesson 5: the answer is nowhere until the cut, and the guess is never saved", async ({ page }) => {
  const { companies } = await api("");
  const { reviewedFiscalYear } = companies.find((company) => company.ticker === "AAPL");
  const { statement } = await api(`/aapl/income-statements/${reviewedFiscalYear}`);
  const amount = (id) => statement.lines.find((line) => line.id === id).value;
  const answer = ((amount("net-income") / amount("total-net-sales")) * 100).toFixed(1);
  const main = page.locator("main");
  const visibleText = () => main.evaluate((node) => node.innerText);
  // The desk's own text also covers what only a screen reader or an opened source would say.
  const deskText = () => page.locator("[data-topdesk]").evaluate((node) => node.textContent + node.outerHTML);
  const cut = page.getByRole("button", { name: "Cut it and see" });

  await open(page, lesson("net-profit-margin"));
  expect(await visibleText()).not.toContain(answer);
  expect(await deskText()).not.toContain(answer);
  const before = await storage(page);

  await page.getByRole("slider").fill("37");
  await cut.tap();
  await expect(card(page)).toContainText("You guessed $37.");
  await expect(card(page)).toContainText(`$${answer}`);
  expect(await visibleText()).toContain("Practice more");
  expect(await storage(page)).toBe(before);

  await page.reload();
  await hydrated(page);
  await expect(cut).toBeVisible();
  await expect(page.getByRole("slider")).toHaveValue("50");
  expect(await visibleText()).not.toContain(answer);

  // "Just show me" says nothing about a guess.
  await page.getByRole("button", { name: "Just show me" }).tap();
  await expect(card(page)).toContainText(`$${answer}`);
  await expect(card(page)).not.toContainText("You guessed");

  // Lists show lesson 5's desk before the cut: one strip and no answer.
  await open(page, "/learn");
  const small = page.locator(`a[href="${lesson("net-profit-margin")}"]`);
  await expect(small.locator("[data-kind=strip]")).toHaveCount(1);
  expect(await small.evaluate((node) => node.outerHTML)).not.toContain(answer);
});

test("Start again brings back the first step with no guess", async ({ page }) => {
  await open(page, lesson("investing-financing-cash-flow"));
  const first = await stepId(page);
  await playLesson(page);
  await card(page).getByRole("button", { name: "Start again" }).tap();
  await expect(card(page).locator("[data-step]")).toHaveAttribute("data-step", first);
  await expect(card(page).locator('button[aria-pressed="true"]')).toHaveCount(0);
  await expect(action(page)).toHaveAttribute("aria-disabled", "true");
  await expect(action(page)).toBeFocused();
});

test("lesson 7: Microsoft's desk ends at the change in cash it reported, exchange rates included", async ({ page }) => {
  const { companies } = await api("");
  const { slug, reviewedFiscalYear } = companies.find((company) => company.ticker === "MSFT");
  const { statement } = await api(`/${slug}/cash-flow-statements/${reviewedFiscalYear}`);
  const billions = (value) => `$${(Math.abs(value) / 1e9).toFixed(1)}B`;
  const { exchangeRateEffect, netChange } = statement.cashMovement;
  expect(exchangeRateEffect.value).not.toBe(0);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, `${lesson("investing-financing-cash-flow")}?company=${slug}`);
  const said = [];
  const desk = [];
  await playLesson(page, async () => {
    said.push(await card(page).locator("[data-step]").innerText());
    desk.push(await page.getByRole("list", { name: /^On the desk now/ }).innerText());
  });
  expect(said.join(" ")).toMatch(/exchange rates/);
  expect(desk.at(-1)).toContain(`${netChange.value < 0 ? "−" : "+"}${billions(netChange.value)}`);
  // Under the desk, all four lines and the reported total, to the dollar.
  const receipt = page.getByRole("table", { name: "Three activities and exchange rates add up to the change in cash" });
  for (const value of [exchangeRateEffect.value, netChange.value]) await expect(receipt).toContainText(`$${Math.abs(value).toLocaleString("en-US")}`);
});

test("the printed line stays Apple's when another company is chosen", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const [slug, line] of [["free-cash-flow", 3], ["revenue-growth", 1]]) {
    const printed = page.locator("[data-stage] [data-line]").nth(line - 1);
    const lines = [];
    for (const company of ["aapl", "msft"]) {
      await open(page, `${lesson(slug)}?company=${company}`);
      await playLesson(page);
      await expect(printed).toHaveAttribute("data-state", "new");
      lines.push(await printed.innerText());
    }
    await expect(card(page)).toContainText("Your checkup is about Apple");
    expect(lines[0]).toContain("Apple");
    // Word for word the same as on Apple's page.
    expect(lines[1]).toBe(lines[0]);
  }
});

test("the sheet prints only finished parts: none, some and all", async ({ page }) => {
  test.setTimeout(60_000);
  // While a page streams in, React keeps a second copy of the sheet in a hidden box: not part of the page.
  const states = () => page.locator("[data-line]").evaluateAll((lines) => lines.filter((line) => !line.closest("[hidden]")).map((line) => line.dataset.state));
  const withProgress = async (exploredConceptIds, path) => {
    await open(page, path);
    await page.evaluate((ids) => localStorage.setItem("finpath.learning-progress", JSON.stringify({ version: 1, exploredConceptIds: ids })), exploredConceptIds);
    await page.reload();
    await hydrated(page);
  };
  const all = lessonCatalog.map(({ id }) => id);
  const someParts = ["business-model", "revenue", "revenue-growth", "profit", "operating-cash-flow", "investing-financing-cash-flow", "free-cash-flow"];
  for (const path of ["/", "/learn"]) {
    for (const [ids, count, expected] of [
      [[], 0, ["todo", "todo", "todo", "todo", "todo"]],
      // Part 2 is only half done, so its line is not printed.
      [someParts, 2, ["printed", "todo", "printed", "todo", "todo"]],
      [all, 5, ["printed", "printed", "printed", "printed", "printed"]],
    ]) {
      await withProgress(ids, path);
      await expect(page.getByText(`${count} of 5 lines printed so far.`)).toBeVisible();
      expect(await states()).toEqual(expected);
    }
  }
  // At the end of a part: this part's line is new, earlier ones only if they are finished.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await withProgress(["profit"], lesson("net-profit-margin"));
  await playLesson(page);
  await expect(page.locator("[data-stage] [data-line]")).toHaveCount(5);
  expect(await states()).toEqual(["todo", "new", "todo", "todo", "todo"]);
});

test("lesson 7: the words and the paper agree on which way investing cash moved", async ({ page }) => {
  const { companies } = await api("");
  const { reviewedFiscalYear } = companies.find((company) => company.ticker === "AAPL");
  const { statement } = await api(`/aapl/cash-flow-statements/${reviewedFiscalYear}`);
  const investing = statement.sections.find((section) => section.id === "investing").lines.at(-1).value;
  // Apple's newest reviewed year is a net outflow; an inflow would need new wording checks here.
  expect(investing).toBeLessThan(0);
  const amount = `$${(Math.abs(investing) / 1e9).toFixed(1)}B`;

  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, lesson("investing-financing-cash-flow"));
  const said = [];
  const widths = new Map();
  await playLesson(page, async (step) => {
    said.push(await card(page).locator("[data-step]").innerText());
    const strips = await page.locator("[data-stage] [data-kind=strip]").evaluateAll((nodes) => nodes.map((node) => [node.dataset.item, node.innerText.replace(/\s+/g, " "), node.offsetWidth]));
    widths.set(step, strips);
  });
  const cutOff = [...widths.values()].flat().find(([, text]) => text.includes(amount));
  expect(cutOff, "a strip with the investing amount").toBeTruthy();
  expect(said.join(" ")).toContain(amount);
  // The receipt says the same way in words.
  await expect(page.getByText(`−${amount}, cash went out`).or(page.getByText(`-${amount}, cash went out`))).toBeVisible();
});

test("lesson pages never fetch three.js; Home does, once the page is quiet", async ({ page }) => {
  test.setTimeout(90_000);
  const scripts = new Map();
  page.on("response", (response) => {
    if (response.request().resourceType() === "script" && !scripts.has(response.url())) scripts.set(response.url(), response.text().catch(() => ""));
  });
  const loaded = async () => (await Promise.all(scripts.values())).some((code) => code.includes("WebGLRenderer"));
  for (const { href } of lessonCatalog) await open(page, href);
  for (const path of ["/learn", "/explore", "/company/aapl"]) await open(page, path);
  await page.waitForLoadState("networkidle");
  expect(await loaded()).toBe(false);
  await open(page, "/");
  await expect.poll(loaded).toBe(true);
});

test("Home without WebGL lies flat, already cut, at a normal page height", async ({ page }) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
      return /webgl/.test(kind) ? null : real.call(this, kind, ...rest);
    };
    // three.js reports the missing context itself; that is the point of this test.
    console.error = () => {};
  });
  await open(page, "/");
  const year = page.getByRole("region", { name: "Apple’s year on one roll of paper" });
  await expect(year).toHaveAttribute("data-look", "flat");
  await expect(year.locator("[data-stage]")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await year.evaluate((node) => node.offsetHeight / innerHeight)).toBeLessThan(2.5);
});

for (const theme of ["light", "dark"]) {
  test(`${theme}: a practice bar's fill stands out from its track`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    for (const id of ["balance-sheet", "cash-and-debt"]) {
      await open(page, lesson(id));
      await page.evaluate(() => document.querySelectorAll("main details").forEach((item) => (item.open = true)));
      const contrasts = await page.evaluate(() => {
        const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
        const over = (...colours) => {
          canvas.clearRect(0, 0, 1, 1);
          for (const colour of colours) {
            canvas.fillStyle = colour;
            canvas.fillRect(0, 0, 1, 1);
          }
          return [...canvas.getImageData(0, 0, 1, 1).data.slice(0, 3)]
            .map((part) => part / 255)
            .map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4))
            .reduce((sum, part, index) => sum + part * [0.2126, 0.7152, 0.0722][index], 0);
        };
        const page = getComputedStyle(document.body).backgroundColor;
        const bars = [...document.querySelectorAll('main dd[aria-hidden="true"] > i, main [style*="--position-magnitude"], main [style*="--balance-share"]')].filter((fill) => fill.offsetWidth > 0);
        return bars.map((fill) => {
          const track = getComputedStyle(fill.parentElement).backgroundColor;
          const [high, low] = [over(page, track, getComputedStyle(fill).backgroundColor), over(page, track)].sort((a, b) => b - a);
          return (high + 0.05) / (low + 0.05);
        });
      });
      expect(contrasts.length, id).toBeGreaterThanOrEqual(2);
      for (const contrast of contrasts) expect(contrast, id).toBeGreaterThan(3);
    }
  });
}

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
  test(`reduced motion from ${source}: Home shows the finished year, and lessons simply change`, async ({ page }) => {
    if (source === "the device setting") await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, "/");
    if (source === "the site's switch") {
      await page.getByRole("button", { name: "Display" }).tap();
      await page.getByRole("switch", { name: "Reduce motion" }).tap();
      await page.reload();
      await hydrated(page);
    }
    await expect(page.locator("html")).toHaveAttribute("data-motion", "reduce");
    const year = page.getByRole("region", { name: "Apple’s year on one roll of paper" });
    await expect(year.locator("canvas")).toBeHidden();
    await expect(year.locator("[data-stage]")).toBeVisible();
    for (const words of await year.locator("[data-words]").all()) await expect(words).toHaveCSS("opacity", "1");

    await open(page, lesson("profit"));
    await answer(page);
    await action(page).tap();
    await expect(page.locator("[data-stage] [data-item='strip:cost'], [data-stage] [data-kind=strip]").nth(1)).toBeVisible();
    // Nothing on the desk is moving, right after the press.
    expect(await page.evaluate(() => document.querySelector("[data-stage]").getAnimations({ subtree: true }).length)).toBe(0);
  });
}

test("opening pages never writes learning progress", async ({ page }) => {
  test.setTimeout(60_000);
  for (const path of ["/", "/learn", "/explore", "/company/aapl", ...lessonCatalog.map(({ href }) => href)]) {
    await open(page, path);
    expect(await page.evaluate(() => localStorage.getItem("finpath.learning-progress")), path).toBeNull();
  }
});

test("on the narrowest phone, strips side by side keep their names, not only their figures", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const readUntil = async (step) => {
    for (let count = 0; count < 12 && (await stepId(page)) !== step; count += 1) {
      const before = await stepId(page);
      await answer(page);
      await action(page).click();
      await expect(card(page).locator("[data-step]")).not.toHaveAttribute("data-step", before);
    }
    return page.locator("[data-stage]").innerText();
  };
  await open(page, lesson("balance-sheet"));
  const pairs = await readUntil("pairs");
  for (const name of ["Apple", "Microsoft", "Walmart"]) expect(pairs).toContain(name);
  await open(page, lesson("net-profit-margin"));
  const compare = await readUntil("compare");
  expect(compare.match(/Apple, FY\d{4}/gu)?.length).toBe(2);
  expect(compare).toContain("Microsoft");
  await page.setViewportSize({ width: 360, height: 640 });
  await open(page, lesson("profit"));
  const pieces = await readUntil("say");
  for (const name of ["Left for Apple", "Cost of sales", "Running costs", "Income tax"]) expect(pieces).toContain(name);
});

test("the marks ■ ▲ ● ○ stand before a name, never before a number", async ({ page }) => {
  await open(page, "/");
  const papers = page.getByRole("region", { name: "The paper tells you where a number came from" });
  const samples = await papers.locator("p[data-ev]").evaluateAll((all) => all.map((item) => [item.querySelector("span").innerText, item.querySelector("b").innerText]));
  expect(samples.map(([name]) => name[0])).toEqual(["■", "▲", "●", "○"]);
  expect(samples[1][0]).toBe("▲ Sales growth");
  for (const [, value] of samples) expect(value).not.toMatch(/[■▲●○]/u);

  await open(page, lesson("market-cap"));
  await expect(page.locator("[data-stage] [data-kind='note']")).toHaveText(/^●\s*You chose\$200 a share$/u);
});

test("the three closed parts under a lesson have headings of one size", async ({ page }) => {
  await open(page, lesson("profit"));
  const type = (locator) => locator.evaluate((node) => { const { fontSize, fontFamily, fontWeight } = getComputedStyle(node); return [fontSize, fontFamily, fontWeight]; });
  const steps = await type(page.getByRole("button", { name: "All steps as text" }));
  expect(steps[0]).toBe("24px");
  expect(await type(page.locator("[data-practice] > summary"))).toEqual(steps);
  expect(await type(page.locator("[data-detail] > summary"))).toEqual(steps);
});
