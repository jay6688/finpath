/* Finds every place where the figures a reader sees do not add up, because each
   one was rounded on its own ("$158.1B + $1.2B" beside "$159.2B").

   The sums come from the API's exact amounts, not from a list of known cases, so
   next year's filing is checked the same way. A sum counts as visible when all of
   its figures are on screen inside one block of the page. */

import { api } from "./fixtures.mjs";
import { playLesson } from "./player.mjs";

const oneDecimal = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const asDollars = (value) => ({ text: `$${oneDecimal.format(Math.abs(value) / 1e9)}B`, shown: Math.sign(value) * Number((Math.abs(value) / 1e9).toFixed(1)) });
const asPercent = (value) => ({ text: value === 100 ? "100%" : `${Math.abs(value).toFixed(1)}%`, shown: Math.sign(value) * Number(Math.abs(value).toFixed(1)) });

/** Lesson 4's ledger shows shares under 1% with two decimals. */
const asLedgerShare = (value) => {
  const digits = Math.abs(value) < 1 ? 2 : 1;
  return { text: value === 100 ? "100%" : `${Math.abs(value).toFixed(digits)}%`, shown: Math.sign(value) * Number(Math.abs(value).toFixed(digits)) };
};

/** terms (signed) add up to result exactly; `off` says the rounded figures do not. */
function sum(name, terms, result, as = asDollars) {
  const exact = terms.reduce((total, term) => total + term, 0);
  if (Math.abs(exact - result) > 1e-6 * Math.max(1, Math.abs(result))) throw new Error(`${name} does not add up exactly`);
  const parts = terms.map(as);
  const total = as(result);
  const gap = parts.reduce((all, part) => all + part.shown, 0) - total.shown;
  return {
    name,
    texts: [...parts, total].map((part) => part.text),
    off: Math.abs(gap) > 0.005,
    words: `${parts.map((part, i) => `${part.shown < 0 ? "− " : i ? "+ " : ""}${part.text}`).join(" ")} = ${total.shown < 0 ? "−" : ""}${total.text}`,
  };
}

/** Every sum FinPath's reviewed statements hold for one company. */
export async function companySums(company) {
  const read = (path) => api(`/${company.slug}${path}`);
  const newestFirst = (years) => [...years].sort((a, b) => b - a);
  const incomeStatement = newestFirst(company.reviewedFiscalYears.incomeStatement);
  const cashFlow = newestFirst(company.reviewedFiscalYears.cashFlow);
  const balanceSheet = newestFirst(company.reviewedFiscalYears.balanceSheet);
  const sums = [];
  const byId = (lines) => Object.fromEntries(lines.map((line) => [line.id, line.value]));

  const { series } = await read("/overview");
  series.slice(1).forEach((row, index) => {
    sums.push(sum(`Revenue change FY${row.fiscalYear}`, [row.value, -series[index].value], row.value - series[index].value));
  });

  const income = [];
  for (const year of incomeStatement) income.push(byId((await read(`/income-statements/${year}`)).statement.lines));
  if (income[0]) {
    const now = income[0];
    const get = (id) => now[id];
    const steps = [
      ["Gross margin", [["total-net-sales", 1], ["total-cost-of-sales", -1]], "gross-margin"],
      ["Operating income", [["gross-margin", 1], ["total-operating-expenses", -1]], "operating-income"],
      ["Income before taxes", [["operating-income", 1], ["other-income-expense-net", 1]], "income-before-income-taxes"],
      ["Net income", [["income-before-income-taxes", 1], ["income-tax-provision", -1]], "net-income"],
      ["Revenue to net income", [["total-net-sales", 1], ["total-cost-of-sales", -1], ["total-operating-expenses", -1], ["other-income-expense-net", 1], ["income-tax-provision", -1]], "net-income"],
    ];
    for (const [name, terms, result] of steps) {
      if ([...terms.map(([id]) => id), result].every((id) => get(id) !== undefined)) {
        sums.push(sum(name, terms.map(([id, sign]) => sign * get(id)), get(result)));
      }
    }
    const whole = steps.at(-1);
    if ([...whole[1].map(([id]) => id), whole[2]].every((id) => get(id) !== undefined)) {
      const share = (id) => (get(id) / get("total-net-sales")) * 100;
      const parts = whole[1].slice(1).map(([id, sign]) => -sign * share(id));
      sums.push(sum("Shares of revenue", [...parts, share(whole[2])], 100, asLedgerShare));
    }
    if (income[1]) {
      for (const id of Object.keys(now)) {
        if (income[1][id] !== undefined) sums.push(sum(`Change in ${id}`, [now[id], -income[1][id]], now[id] - income[1][id]));
      }
    }
  }

  if (cashFlow[0]) {
    const { statement } = await read(`/cash-flow-statements/${cashFlow[0]}`);
    const totals = statement.sections.map((section) => {
      const lines = section.lines.map((line) => line.value);
      sums.push(sum(`All ${section.id} lines`, lines.slice(0, -1), lines.at(-1)));
      return lines.at(-1);
    });
    const { beginningCash, exchangeRateEffect, netChange, endingCash } = statement.cashMovement;
    if (exchangeRateEffect) {
      const activities = totals.reduce((all, value) => all + value, 0);
      sums.push(sum("Three activities", totals, activities));
      sums.push(sum("Three activities and exchange rates", [...totals, exchangeRateEffect.value], netChange.value));
      sums.push(sum("Activities' net plus exchange rates", [activities, exchangeRateEffect.value], netChange.value));
    } else {
      sums.push(sum("Three activities", totals, netChange.value));
    }
    sums.push(sum("Cash balance", [beginningCash.value, netChange.value], endingCash.value));

    const operating = statement.sections.find((section) => section.id === "operating").lines;
    const group = (role) => operating.filter((line) => line.role === role).map((line) => line.value);
    const add = (values) => values.reduce((total, value) => total + value, 0);
    const [netIncome, cash] = [operating[0].value, operating.at(-1).value];
    const [nonCash, timing] = [[...group("non-cash-adjustment"), ...group("net-income-adjustment")], group("operating-timing-adjustment")];
    const reference = Math.max(Math.abs(add(nonCash)), Math.abs(add(timing)));
    sums.push(sum("Non-cash effects", nonCash, add(nonCash)));
    sums.push(sum("Operating-timing effects", timing, add(timing)));
    sums.push(sum("After non-cash effects", [netIncome, add(nonCash)], netIncome + add(nonCash)));
    sums.push(sum("After timing effects", [netIncome + add(nonCash), add(timing)], cash));
    sums.push(sum("Net adjustment", [add(nonCash), add(timing)], cash - netIncome));
    sums.push(sum("Net income to operating cash", [netIncome, add(nonCash), add(timing)], cash));
    sums.push(sum("Operating cash less net income", [cash, -netIncome], cash - netIncome));
    for (const [name, lines] of [["Non-cash", nonCash], ["Timing", timing]]) {
      sums.push(sum(`${name} bar shares`, lines.map((line) => (line / reference) * 100), (add(lines) / reference) * 100, asPercent));
    }
    const equipment = byId(statement.sections.find((section) => section.id === "investing").lines)["payments-for-property-plant-and-equipment"];
    sums.push(sum("Free cash flow", [cash, equipment], cash + equipment));
    sums.push(sum("Free cash flow less net income", [cash + equipment, -netIncome], cash + equipment - netIncome));
  }

  if (balanceSheet[0]) {
    const { statement } = await read(`/balance-sheets/${balanceSheet[0]}`);
    const assets = statement.assets.value;
    const claims = [statement.liabilities, ...statement.otherClaims, statement.equity].map((line) => line.value);
    sums.push(sum("Liabilities and equity", claims, assets));
    sums.push(sum("Shares of assets", claims.map((claim) => (claim / assets) * 100), 100, asPercent));
    for (const line of [statement.liabilities, statement.simpleBorrowings]) {
      if (line.evidenceKind === "derived" && line.inputs) {
        const inputs = line.inputs.map((input) => input.value);
        const total = inputs.reduce((all, value) => all + value, 0);
        if (total === line.value) sums.push(sum(line.id, inputs, line.value));
      }
    }
    const cash = statement.cashAndCashEquivalents.value;
    const borrowings = statement.simpleBorrowings.value;
    const securities = statement.supplementalFinancialAssets.map((line) => line.value);
    let held = cash;
    securities.forEach((security, index) => {
      held += security;
      sums.push(sum(`Cash plus ${index + 1} securities lines`, [cash, ...securities.slice(0, index + 1)], held));
      sums.push(sum(`Cash plus ${index + 1} securities lines, less borrowings`, [held, -borrowings], held - borrowings));
    });
    sums.push(sum("Cash less borrowings", [cash, -borrowings], cash - borrowings));
  }
  return sums;
}

/** Runs in the page: where are all of a sum's figures visible in one block, and is a note in that block? */
export function findShownSums([sums, accepted]) {
  const figure = /\$[\d,]+\.\dB|(?<![\d.])\d+(?:\.\d+)?%/g;
  const count = (texts) => texts.reduce((map, text) => map.set(text, (map.get(text) ?? 0) + 1), new Map());
  // Read each block once: the page doesn't change while this runs.
  const figures = new Map();
  const holds = (element, need) => {
    if (!figures.has(element)) figures.set(element, count(element.innerText?.match(figure) ?? []));
    const have = figures.get(element);
    return [...need].every(([text, times]) => (have.get(text) ?? 0) >= times);
  };
  const main = document.querySelector("main") ?? document.body;
  const blocks = [...main.querySelectorAll("section, figure, aside, article, table, details")];
  const found = [];
  for (const item of sums) {
    const need = count(item.texts);
    const inside = blocks.filter((block) => holds(block, need));
    const closest = inside.filter((block) => !inside.some((other) => other !== block && block.contains(other)));
    for (const block of closest) {
      // "Beside" means in the same section or open panel, or directly next to it.
      const home = block.closest("section, details") ?? block;
      const beside = [...home.querySelectorAll("[data-rounding-note]"), ...[...home.parentElement.children].filter((node) => node.matches("[data-rounding-note]"))];
      const explained = beside.some((note) => note.checkVisibility({ visibilityProperty: true }) && accepted.some((text) => note.innerText.includes(text)));
      const heading = (home.querySelector("h2, h3, h4, summary")?.innerText ?? "").replace(/\s+/g, " ");
      found.push({ name: item.name, words: item.words, off: item.off, heading, explained });
    }
  }
  return found;
}

const openAll = (page) =>
  page.evaluate(() => {
    document.querySelectorAll("main details").forEach((item) => (item.open = true));
    document.querySelectorAll("main button[aria-expanded=false]:not([popovertarget])").forEach((button) => button.click());
  });

/** Opens everything a reader can open, one state at a time, and calls `look` in each. */
export async function everyState(page, look) {
  await openAll(page);
  // Every step of the lesson, before and after it is answered; this also brings out lesson 5's hidden part.
  if (await page.locator("[data-lesson-card] [data-step]").count()) await playLesson(page, look);
  await openAll(page);
  await look();
  const controls = page.locator("main button[aria-pressed], main button[role=switch]");
  for (let index = 0; index < (await controls.count()); index += 1) {
    const control = controls.nth(index);
    if (!(await control.isVisible()) || !(await control.isEnabled())) continue;
    await control.evaluate((node) => node.click());
    await openAll(page);
    await look();
  }
}
