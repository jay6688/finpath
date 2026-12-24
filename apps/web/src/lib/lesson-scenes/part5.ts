// Lessons 12-14: one share, all shares, and a price the learner chooses.
import { formatBillions, formatDate } from "../../components/v3/format.ts";
import type { CompanyEarningsPerShare, CompanySharesOutstanding } from "@/lib/api";
import { parseReportedPositiveEps } from "../pe-ratio-learning.ts";
import { scaleFor, type Scene, type SceneItem } from "../paper-scene.ts";
import { peLine } from "./lines.ts";
import { formatTotal, marketCap, newLearner } from "./live.ts";
import type { LessonPlan, Step } from "./types.ts";
import { perShareChoices } from "./words.ts";
import { billions, calculatedSource, figure, live, reportedSource, say, shortName, sourceBook, term, yearSpan } from "./write.ts";

type Company = { ticker: string; slug: string; name: string };
const inBillions = (count: number) => `${(count / 1e9).toFixed(1)} billion`;
export const priceSlider = { sets: "price", label: "The price you choose for one share", min: 50, max: 300, step: 10 } as const;

const flat = { unit: "dollars" as const, max: 100, step: 20, minor: 10, rows: 1, noRuler: true };

/* ---------------- Lesson 12 ---------------- */

export function epsPlan(company: Company, response: CompanyEarningsPerShare, question: string): LessonPlan | null {
  const s = response.statement;
  const profit = s.earningsNumerator.value;
  const eps = s.dilutedEps.value;
  const shares = s.dilutedWeightedAverageShares.value;
  if (profit <= 0 || !(Number(eps) > 0)) return null;
  const name = shortName(company.name);
  const book = sourceBook();
  const profitSource = book.add("profit", reportedSource(company.name, `${s.earningsNumerator.reportedLabel}, ${yearSpan(s)}`, s));
  const sharesSource = book.add("shares", reportedSource(company.name, `${s.dilutedWeightedAverageShares.reportedLabel}, ${yearSpan(s)}`, s));
  const epsSource = book.add("eps", reportedSource(company.name, `Diluted earnings per share, ${yearSpan(s)}`, s));
  const whole = (chopped: boolean): Scene => ({
    unit: "billions",
    ...scaleFor(profit),
    rows: 1,
    middle: true,
    items: [
      {
        kind: "strip", id: "profit", row: 0, from: 0, amount: profit, ev: "reported", enter: "unroll", name: `${name}’s profit`, value: formatBillions(profit), source: profitSource,
        ...(chopped ? { look: "chopped" as const, silent: true } : { marked: true }),
      },
      ...(chopped ? [{ kind: "caption", id: "wide", row: 0, at: 0, place: "under", text: "Drawn wide. The real slips would be far too thin to see.", delay: 500 } satisfies SceneItem] : []),
    ],
  });
  const one: Scene = {
    ...flat,
    items: [
      ...[4, 3, 2, 1].map((index): SceneItem => ({ kind: "back", id: `back-${index}`, index, delay: (4 - index) * 70 })),
      { kind: "slip", id: "profit", ev: "reported", name: "Profit for one share", value: `$${eps}`, source: epsSource },
    ],
  };
  const choices = perShareChoices(Number(eps));
  const each = () => figure(`$${eps}`, "reported", epsSource);
  const steps: Step[] = [
    {
      id: "start",
      say: [say`${name}’s profit, ${billions(profit, "reported", profitSource)}, belongs to everyone who owns its shares. ${choices ? "How much is that for one share?" : "Cut it up and see how much that is for one share."}`],
      ...(choices ? { guess: { choices, right: 1 } } : {}),
      button: "Cut it into one slip per share",
      icon: "cut",
      scene: whole(false),
    },
    {
      id: "slips",
      say: [say`Over the year there were about ${figure(inBillions(shares), "reported", sharesSource)} shares. So the strip becomes ${inBillions(shares)} equal slips.`],
      button: "Pick up one slip",
      scene: whole(true),
    },
    {
      id: "one",
      say: [say`One slip is worth ${each()}.`, say`This is ${term("earnings per share")}, or EPS.`],
      told: true,
      button: "Check yourself",
      scene: one,
    },
    {
      id: "check",
      say: [],
      check: {
        question: say`If you own one ${name} share, does ${name} send you this ${each()}?`,
        choices: ["Yes, every year", "No, it is your share of the profit, not a payment"],
        answer: 1,
        yes: "Right. EPS isn’t a dividend, the share price or cash per share.",
        no: "Not quite. It only shows how the profit divides up. Nothing is paid out by this number.",
      },
      button: "Finish",
      scene: one,
    },
    { id: "say", say: [], line: say`In FY${String(s.fiscalYear)}, ${name} earned ${each()} per diluted share.`, scene: one },
  ];
  return { company, question, sources: book.sources, steps };
}

/* ---------------- Lesson 13 ---------------- */

export function marketCapPlan(company: Company, response: CompanySharesOutstanding, question: string): LessonPlan | null {
  const { fact } = response;
  if (!(fact.value > 0)) return null;
  const name = shortName(company.name);
  const book = sourceBook();
  const sharesSource = book.add("shares", reportedSource(company.name, `Shares outstanding on ${formatDate(fact.asOfDate)}`, fact));
  const totalSource = book.add("total", calculatedSource(company.name, "The price you chose × shares outstanding", fact));
  const price = newLearner.price;
  const start = marketCap(fact.value, price);
  const scale = scaleFor(fact.value * priceSlider.max);
  const count = () => figure(inBillions(fact.value), "reported", sharesSource);
  const scene = (multiplied: boolean): Scene => ({
    unit: "trillions",
    ...scale,
    rows: 2,
    items: [
      { kind: "note", id: "price", row: 0, name: "You chose", value: `$${price} a share` },
      ...(multiplied
        ? [{ kind: "strip", id: "total", row: 1, from: 0, amount: Number(start) / 100, ev: "calculated", name: `${inBillions(fact.value)} shares × your price`, value: formatTotal(start), source: totalSource, enter: "unroll", marked: true } satisfies SceneItem]
        : []),
    ],
  });
  const liveWith = { kind: "market-cap" as const, shares: fact.value, strip: "total" };
  const steps: Step[] = [
    {
      id: "start",
      say: [say`FinPath never shows real share prices, so you choose one. Any number works.`],
      slider: priceSlider,
      button: "Multiply by every share",
      icon: "roll",
      scene: scene(false),
      live: { ...liveWith, strip: null },
    },
    {
      id: "total",
      say: [
        say`On ${formatDate(fact.asOfDate)}, ${name} had ${count()} shares. At your price, all of them together would cost ${live("total", "calculated")}. That is ${term("market cap")}.`,
        say`Move the price and watch the strip.`,
      ],
      slider: priceSlider,
      button: "Check yourself",
      scene: scene(true),
      live: liveWith,
    },
    {
      id: "check",
      say: [],
      check: {
        question: say`You double the price. What happens to the number of shares?`,
        choices: ["It doubles", "It doesn’t move", "It halves"],
        answer: 1,
        yes: "Right. Only the total changes.",
        no: `Think of the slider. The ${inBillions(fact.value)} never moved.`,
      },
      button: "Finish",
      scene: scene(true),
      live: liveWith,
    },
    {
      id: "say",
      say: [],
      line: say`At ${live("price", "yours")} a share — a price I chose — ${name}’s shares would add up to ${live("total", "calculated")}.`,
      scene: scene(true),
      live: liveWith,
    },
  ];
  return { company, question, sources: book.sources, steps };
}

/* ---------------- Lesson 14 ---------------- */

export function pePlan(company: Company, response: CompanyEarningsPerShare, question: string): LessonPlan | null {
  const s = response.statement;
  const eps = s.dilutedEps.value;
  try {
    parseReportedPositiveEps(eps);
  } catch {
    return null; // zero or negative earnings: the page shows today's message instead
  }
  const each = Number(eps);
  const name = shortName(company.name);
  const book = sourceBook();
  const epsSource = book.add("eps", reportedSource(company.name, `Diluted earnings per share, ${yearSpan(s)}`, s));
  const price = newLearner.price;
  const scene = (stage: 0 | 1 | 2): Scene => ({
    unit: "dollars",
    max: Math.max(330, Math.ceil((each * 1.1) / 10) * 10),
    step: 50,
    minor: 10,
    rows: 2,
    rowsPhone: 3,
    items: [
      { kind: "strip", id: "price", row: 0, from: 0, amount: price, ev: "yours", name: "Your price for one share", phoneName: "Your price", value: `$${price}`, enter: "unroll" },
      ...(stage === 1
        ? [{ kind: "strip", id: "slip", row: 1, from: 0, amount: each, ev: "reported", name: "One year of profit for one share", value: `$${eps}`, source: epsSource, enter: "drop" } satisfies SceneItem]
        : []),
      ...(stage === 2
        ? [
            { kind: "strip", id: "slip", row: 1, from: 0, amount: price, ev: "reported", look: "slips", each, silent: true, name: `Slips of $${eps}, laid along your price`, enter: "drop" } satisfies SceneItem,
            { kind: "caption", id: "count", row: 1, at: 0, place: "under", big: true, ev: "calculated", marked: true, value: "", text: "slips long", delay: 600 } satisfies SceneItem,
          ]
        : []),
    ],
  });
  const at = (slips: boolean) => ({ kind: "pe" as const, eps, slips });
  const steps: Step[] = [
    {
      id: "start",
      say: [say`Choose a price for one share. FinPath never shows a real one, so any number works. This time the strip is your price.`],
      slider: priceSlider,
      button: "Put down one year of profit",
      scene: scene(0),
      live: at(false),
    },
    {
      id: "slip",
      say: [say`In FY${String(s.fiscalYear)}, ${name} earned ${figure(`$${eps}`, "reported", epsSource)} for each share.${each * 2 < priceSlider.min ? " That slip is much shorter than your price." : ""}`],
      button: "Lay slips until they reach it",
      scene: scene(1),
      live: at(false),
    },
    {
      id: "count",
      say: [
        say`It takes ${live("ratio", "calculated")} slips. That is the ${term("P/E ratio")}: your price is ${live("ratio", "calculated")} times one year of earnings.`,
        say`Move the price and count again.`,
      ],
      slider: priceSlider,
      button: "Check yourself",
      scene: scene(2),
      live: at(true),
    },
    {
      id: "check",
      say: [],
      check: {
        question: say`You double the price. What happens to the P/E ratio?`,
        choices: ["It doubles", "It stays the same", "It halves"],
        answer: 0,
        yes: `Yes. The slip stays $${eps}, so twice as many fit.`,
        no: "The slip never changes. Twice the price needs twice the slips.",
      },
      button: "Finish",
      scene: scene(2),
      live: at(true),
    },
    {
      id: "say",
      say: [],
      line: peLine({ name, fiscalYear: s.fiscalYear }),
      button: "Print it on your checkup",
      icon: "print",
      scene: scene(2),
      live: at(true),
    },
  ];
  return { company, question, sources: book.sources, steps };
}
