// Lessons 4-5: how much it earns.
import { formatBillions, formatPerHundred } from "../../components/v3/format.ts";
import type { IncomeLessonData, IncomeResult, ReconciledIncome } from "@/lib/v3-data";
import { scaleFor, type Scene, type SceneItem, type StripItem } from "../paper-scene.ts";
import { marginLine } from "./lines.ts";
import { withRounding } from "./rounding.ts";
import type { LessonPlan, Step } from "./types.ts";
import { barelyVisible, goneSentence, leftAnswer, leftChoices, leftPhrase } from "./words.ts";
import { billions, calculatedSource, figure, reportedSource, say, shortName, sourceBook, term, yearSpan } from "./write.ts";

/* ---------------- Lesson 4 ---------------- */

type CutStage = 0 | 1 | 2 | 3 | 4 | 5;

/** One strip, cut until net income is left. Also the flat picture on Home. */
export function profitPlan(income: ReconciledIncome, question: string): LessonPlan | null {
  const s = income.statement.statement;
  const name = shortName(income.company.name);
  const { lines } = income;
  const sales = lines["total-net-sales"];
  const cost = lines["total-cost-of-sales"];
  const gross = lines["gross-margin"];
  const running = lines["total-operating-expenses"];
  const operating = lines["operating-income"];
  const other = lines["other-income-expense-net"];
  const beforeTax = lines["income-before-income-taxes"];
  const tax = lines["income-tax-provision"];
  const net = lines["net-income"];
  // The drawing is one strip that only gets shorter; a loss or a tax credit needs another drawing.
  if (![sales, cost, gross, running, operating, beforeTax, tax, net].every((amount) => amount >= 0)) return null;

  const book = sourceBook();
  const from = (key: string, what: string) => book.add(key, reportedSource(income.company.name, `${what}, ${yearSpan(s)}`, s));
  const src = {
    sales: from("sales", "Revenue"),
    cost: from("cost", "Cost of sales"),
    gross: from("gross", "Gross margin"),
    running: from("running", "Operating expenses"),
    operating: from("operating", "Operating income"),
    other: from("other", "Other income and expense, net"),
    beforeTax: from("beforeTax", "Income before income taxes"),
    tax: from("tax", "Income taxes"),
    net: from("net", "Net income"),
  };
  const taped = other > 0;
  const rows = other < 0 ? 5 : 4;
  const scale = scaleFor(Math.max(sales, beforeTax));

  const scene = (stage: CutStage): Scene => {
    const top = [
      [`All of ${name}’s sales`, sales, src.sales],
      ["After making the products", gross, src.gross, "Left so far"],
      ["After running the company", operating, src.operating, "Left so far"],
      ["Before tax", beforeTax, src.beforeTax],
      [`Left for ${name}`, net, src.net],
    ][Math.min(stage, 4)] as [string, number, string, string?];
    const items: SceneItem[] = [
      {
        kind: "strip",
        id: "main",
        row: 0,
        from: 0,
        amount: top[1],
        ev: "reported",
        name: top[0],
        ...(top[3] ? { phoneName: top[3] } : {}),
        value: formatBillions(top[1]),
        source: top[2],
        tear: stage ? "left" : "both",
        marked: stage === 5,
        enter: "unroll",
      },
    ];
    const piece = (id: string, row: number, at: number, amount: number, label: string, source: string, tilt: number, tear: "right" | "none" = "none"): StripItem => ({
      kind: "strip", id, row, from: at, amount, ev: "reported", name: label, value: formatBillions(amount), source, tear, tilt, cut: { of: "main", at },
    });
    if (stage >= 1) items.push(piece("cost", 1, gross, cost, "Cost of sales", src.cost, 0.5, "right"));
    if (stage >= 2) items.push(piece("running", 2, operating, running, "Running costs", src.running, -0.6));
    if (stage >= 3 && taped && stage < 4) {
      items.push(
        { kind: "strip", id: "other", row: 0, from: operating, amount: other, ev: "reported", tear: "none", silent: true, afterTape: true, enter: "drop" },
        { kind: "tape", id: "tape-other", row: 0, at: operating, delay: 300 },
      );
    }
    if (stage >= 3 && other < 0) items.push(piece("other", 3, beforeTax, -other, "Other costs", src.other, 0.6));
    if (stage >= 4) items.push(piece("tax", rows - 1, net, tax, "Income tax", src.tax, 0.8));
    return { unit: "billions", ...scale, rows, items };
  };

  const gone = goneSentence(cost, sales);
  const right = leftAnswer(net, sales);
  const left = leftPhrase(net, sales);
  const thin = barelyVisible(other, sales);
  const steps: Step[] = [
    {
      id: "start",
      say: [
        say`This strip is every dollar customers paid ${name} in one year: ${billions(sales, "reported", src.sales)}. ${right === null ? "Cut every cost and tax off it, one at a time." : "After every cost and tax, how much of it do you think is left?"}`,
      ],
      ...(right === null ? {} : { guess: { choices: leftChoices, right } }),
      button: "Cut off the cost of sales",
      icon: "cut",
      scene: scene(0),
    },
    {
      id: "cost",
      say: [say`What it took to make and deliver what ${name} sold: ${billions(cost, "reported", src.cost)}.${gone ? ` ${gone}` : ""}`],
      button: "Cut off the running costs",
      icon: "cut",
      scene: scene(1),
    },
    {
      id: "running",
      say: [say`Research, selling and running the company: ${billions(running, "reported", src.running)}. Accountants call these operating expenses.`],
      button: other === 0 ? "Cut off the tax" : taped ? "Tape on other income" : "Cut off other costs",
      icon: taped ? "tape" : "cut",
      scene: scene(2),
    },
    ...(other === 0
      ? []
      : [
          {
            id: "other",
            say: [
              taped
                ? say`${name} also earned ${billions(other, "reported", src.other)} from outside its main business.${thin ? " It is on the desk, but at this scale you can barely see it." : ""}`
                : say`Outside its main business, ${name} lost ${billions(-other, "reported", src.other)}. That comes off too.${thin ? " At this scale you can barely see it." : ""}`,
            ],
            button: "Cut off the tax",
            icon: "cut",
            scene: scene(3),
          } satisfies Step,
        ]),
    {
      id: "tax",
      say: [say`Income tax: ${billions(tax, "reported", src.tax)}. Nothing else comes off after this.`],
      button: "Mark what’s left",
      icon: "mark",
      scene: scene(4),
    },
    {
      id: "left",
      say: [
        say`${billions(net, "reported", src.net)} is left${left ? `, ${left}` : ""}.`,
        say`This is ${term("net income")}, the number people mean when they say profit.`,
      ],
      told: true,
      button: "Check yourself",
      scene: scene(5),
    },
    {
      id: "check",
      say: [],
      check: {
        question: say`What is net income?`,
        choices: ["Everything customers paid", "What’s left after every cost and tax", `The cash in ${name}’s bank account`],
        answer: 1,
        yes: "Yes. It is the piece still at the top after every cut.",
        no: "Look at the top strip. It is what’s left after every cut.",
      },
      button: "Finish",
      scene: scene(5),
    },
    {
      id: "say",
      say: [],
      line: say`In FY${String(s.fiscalYear)}, ${name} kept ${billions(net, "reported", src.net)} after all costs and taxes.`,
      scene: scene(5),
    },
  ];
  return withRounding({ company: income.company, question, sources: book.sources, steps }, [
    { terms: [sales, -cost], total: gross },
    { terms: [gross, -running], total: operating },
    { terms: [operating, other], total: beforeTax },
    { terms: [beforeTax, -tax], total: net },
    { terms: [sales, -cost, -running, other, -tax], total: net },
  ]);
}

/* ---------------- Lesson 5 ---------------- */

const perHundredScale = { unit: "dollars" as const, max: 108, step: 10, minor: 5 };

export function marginPlan(data: IncomeLessonData, question: string): LessonPlan | null {
  const apple = data.apple?.state === "available" ? data.apple : null;
  if (!apple) return null;
  const prior = data.applePriorYear?.state === "available" ? data.applePriorYear : null;
  const kept = apple.derivation.displayPercent;
  if (!(kept > 0 && kept < 100)) return null;
  const name = shortName(apple.company.name);
  const book = sourceBook();
  const from = (key: string, income: ReconciledIncome) =>
    book.add(key, calculatedSource(income.company.name, `Net income ÷ revenue × $100, ${yearSpan(income.statement.statement)}`, income.statement.statement));
  const nowSource = from("kept", apple);
  const priorSource = prior ? from("prior", prior) : undefined;

  const start: Scene = {
    ...perHundredScale,
    rows: 1,
    middle: true,
    items: [{ kind: "strip", id: "kept", row: 0, from: 0, amount: 100, ev: "reported", look: "folds", name: "", enter: "unroll", silent: true }],
  };
  const cut: Scene = {
    ...perHundredScale,
    rows: 2,
    items: [
      { kind: "strip", id: "kept", row: 0, from: 0, amount: kept, ev: "calculated", look: "folds", name: `${name} kept`, value: formatPerHundred(kept), source: nowSource, tear: "left", marked: true },
      { kind: "strip", id: "gone", row: 1, from: kept, amount: 100 - kept, ev: "reported", look: "folds", name: "Went on costs and tax", tear: "right", tilt: 0.4, cut: { of: "kept", at: kept } },
    ],
  };

  const rows: Array<{ income: IncomeResult; id: string; label: string; phoneName?: string; source?: string }> = [
    { income: apple, id: "kept", label: `${name}, this year`, phoneName: `${name}, FY${apple.statement.statement.fiscalYear}`, source: nowSource },
    ...(prior ? [{ income: prior, id: "prior", label: `${name}, last year`, phoneName: `${name}, FY${prior.statement.statement.fiscalYear}`, source: priorSource }] : []),
    ...data.others.map((other) => ({
      income: other,
      id: other.company.ticker,
      label: shortName(other.company.name),
      ...(other.state === "available" ? { source: from(other.company.ticker, other) } : {}),
    })),
  ];
  const drawable = rows.filter(({ income }) => income.state !== "available" || (income.derivation.displayPercent > 0 && income.derivation.displayPercent <= 100));
  const compare: Scene = {
    ...perHundredScale,
    rows: drawable.length,
    items: drawable.map(({ income, id, label, phoneName, source }, row): SceneItem =>
      income.state === "available"
        ? { kind: "strip", id, row, from: 0, amount: income.derivation.displayPercent, ev: "calculated", look: "folds", name: label, ...(phoneName ? { phoneName } : {}), value: formatPerHundred(income.derivation.displayPercent), source, tear: "left", marked: id === "kept", enter: "grow", delay: row * 140 }
        : { kind: "unchecked", id, row, name: label, reason: "not checked yet" },
    ),
  };
  const others = data.others.filter((other): other is ReconciledIncome => other.state === "available");
  const unchecked = data.others.filter((other) => other.state !== "available");
  const otherText = others.map((other) => say` ${shortName(other.company.name)} kept ${figure(formatPerHundred(other.derivation.displayPercent), "calculated", other.company.ticker)}.`).flat();
  const uncheckedText = unchecked.map((other) => ` ${shortName(other.company.name)} has no strip because FinPath hasn’t checked its income statement yet.`).join("");
  const costs = Math.round((100 - kept) * 10) / 10;

  const steps: Step[] = [
    {
      id: "start",
      say: [say`Billions are hard to picture, so shrink the whole year to $100. Each fold is $1.`, say`How much do you think ${name} kept?`],
      slider: { sets: "guess", label: "Your guess, in dollars out of $100", min: 0, max: 100, step: 1 },
      button: "Cut it and see",
      icon: "cut",
      scene: start,
      live: { kind: "flag", cut: false },
    },
    {
      id: "kept",
      say: [
        say`${name} kept ${figure(formatPerHundred(kept), "calculated", nowSource)} of every $100.`,
        say`That is its ${term("net profit margin")}: profit measured against sales.`,
      ],
      told: true,
      button: "Compare with others",
      scene: cut,
      live: { kind: "flag", cut: true },
    },
    {
      id: "compare",
      say: [say`On a $100 scale, companies of any size fit side by side.${otherText}${uncheckedText}`],
      button: "Check yourself",
      scene: compare,
    },
    {
      id: "check",
      say: [],
      check: {
        question: say`If a company with this margin sold $100 of goods, about how much would be costs and tax?`,
        choices: [formatPerHundred(kept), formatPerHundred(costs), "$100"],
        answer: 1,
        yes: `Yes. $100 minus the ${formatPerHundred(kept)} it keeps.`,
        no: `${formatPerHundred(kept)} is the part it keeps. Take that away from $100.`,
      },
      button: "Finish",
      scene: compare,
    },
    {
      id: "say",
      say: [],
      line: marginLine(
        { name: apple.company.name, fiscalYear: apple.statement.statement.fiscalYear, percent: kept, priorPercent: prior ? prior.derivation.displayPercent : null },
        { now: nowSource, prior: priorSource },
      ),
      button: "Print it on your checkup",
      icon: "print",
      scene: compare,
    },
  ];
  return { company: apple.company, question, sources: book.sources, steps };
}
