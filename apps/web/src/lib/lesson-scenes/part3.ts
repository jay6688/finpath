// Lessons 6-8: does the profit show up as cash? Apple or Microsoft on screen;
// the checkup sentence stays Apple's in lessons 6 and 7.
import { formatBillions, formatSignedBillions } from "../../components/v3/format.ts";
import type { CashChain } from "@/lib/cash-chain";
import type { CashActivityPresentation } from "@/lib/cash-flow-learning";
import type { OperatingCashFlowPresentation } from "@/lib/operating-cash-flow";
import { scaleFor, type Scene, type SceneItem, type StripItem } from "../paper-scene.ts";
import { withRounding } from "./rounding.ts";
import type { LessonPlan, Rich, Step } from "./types.ts";
import {
  barelyVisible, cashAnswer, cashChoices, isMost, lengthPhrase, morePhrase, piecePhrase, sizeAnswer, sizeChoices, whereAnswer, whereChoices,
} from "./words.ts";
import { billions, calculatedSource, capital, reportedSource, say, shortName, sourceBook, term, yearSpan } from "./write.ts";

type Company = { ticker: string; slug: string; name: string };
const value = (evidence: { reportedFact: { value: number } }) => evidence.reportedFact.value;
export const appleLineNote = "This line is about Apple, because it goes into your Apple checkup.";

/** "Apple’s operations brought in…": lesson 6's own sentence, always Apple's. */
export function operatingSentence(chain: CashChain, source?: string): Rich {
  return say`In FY${String(chain.filing.fiscalYear)}, ${shortName(chain.company.name)}’s day-to-day operations brought in ${billions(value(chain.cash.operatingCashFlow), "reported", source)} of cash.`;
}

const verb = (amount: number) => (amount >= 0 ? "added" : "used");

/** Lesson 7's own sentence, always Apple's. */
export function activitySentence(chain: CashChain, sources: { investing?: string; financing?: string } = {}): Rich {
  const investing = value(chain.cash.activityEvidence.investing);
  const financing = value(chain.cash.activityEvidence.financing);
  return say`In FY${String(chain.filing.fiscalYear)}, ${shortName(chain.company.name)}’s investing activities ${verb(investing)} ${billions(Math.abs(investing), "reported", sources.investing)} and financing activities ${verb(financing)} ${billions(Math.abs(financing), "reported", sources.financing)}.`;
}

function chainSources(chain: CashChain, prefix = "") {
  const book = sourceBook(prefix);
  const { filing, company } = chain;
  return {
    book,
    reported: (key: string, what: string) => book.add(key, reportedSource(company.name, `${what}, ${yearSpan(filing)}`, filing)),
    calculated: (key: string, how: string) => book.add(key, calculatedSource(company.name, how, filing)),
  };
}

/** The last two steps, shared: a sentence about Apple, with its note when another company is on screen. */
function appleSay(apple: CashChain | null, company: Company, scene: Scene, sentence: (chain: CashChain) => Rich): Step {
  if (!apple) return { id: "say", say: [say`Apple’s cash flow statement isn’t available right now, so there is no sentence for your checkup here.`], scene };
  return { id: "say", say: [], line: sentence(apple), ...(company.ticker === apple.company.ticker ? {} : { note: appleLineNote }), scene };
}

/* ---------------- Lesson 6 ---------------- */

export function operatingCashPlan(input: {
  company: Company;
  chain: CashChain;
  apple: CashChain | null;
  presentation: OperatingCashFlowPresentation;
  question: string;
}): LessonPlan | null {
  const { chain, presentation, company } = input;
  const name = shortName(company.name);
  const profit = value(chain.netIncome);
  const cash = value(chain.cash.operatingCashFlow);
  const [costs, timing] = presentation.adjustmentGroups;
  const middle = profit + costs.amount;
  if (profit <= 0 || cash <= 0 || middle <= 0 || middle + timing.amount !== cash) return null;

  const { book, reported, calculated } = chainSources(chain);
  const profitSource = reported("profit", "Net income");
  const cashSource = reported("cash", "Operating cash flow");
  const grouped = "Grouped by FinPath from the reported lines";
  const costSource = calculated("costs", `${grouped}: items that change profit but used no cash`);
  const timingSource = calculated("timing", `${grouped}: money counted in one year and moved in another`);
  // Widest moment, with room beside the strips for a label.
  const scale = scaleFor(Math.max(profit, middle, cash), 1.3, 1.62);

  type Stage = 0 | 1 | 2 | 3 | 4;
  const scene = (stage: Stage): Scene => {
    const items: SceneItem[] = [];
    const end = stage >= 3 ? cash : stage === 2 ? middle : profit;
    const kept = stage >= 3 ? Math.min(profit, middle, cash) : Math.min(profit, end);
    items.push({
      kind: "strip", id: "profit", row: 0, from: 0, amount: kept, ev: "reported",
      name: stage >= 2 ? "Profit" : "Profit, on paper", value: formatBillions(profit), source: profitSource,
      tear: stage >= 2 ? "left" : "both", enter: "unroll",
    });
    if (stage >= 1) {
      items.push({
        kind: "strip", id: "cash", row: 1, from: 0, amount: cash, ev: "reported", name: "Cash that came in", value: formatBillions(cash),
        source: cashSource, enter: "unroll", marked: stage === 1 || stage === 4,
      });
    }
    if (stage >= 2 && costs.amount > 0) {
      const length = Math.max(0, Math.min(costs.amount, end - profit));
      if (length > 0) {
        items.push(
          {
            kind: "strip", id: "costs", row: 0, from: profit, amount: length, ev: "calculated", tear: "none", enter: "drop", afterTape: true,
            ...(stage === 2 ? { name: "Costs without cash", phoneName: "Added", value: `+${formatBillions(costs.amount)}`, source: costSource } : { silent: true }),
          },
          { kind: "tape", id: "tape-costs", row: 0, at: profit, delay: 300 },
        );
      }
    }
    if (stage >= 2 && costs.amount < 0) {
      items.push({ kind: "strip", id: "costs", row: 2, from: middle, amount: -costs.amount, ev: "calculated", name: "Gains without cash", value: formatBillions(costs.amount), source: costSource, tear: "none", cut: { of: "profit", at: middle } });
    }
    if (stage >= 3 && timing.amount < 0) {
      items.push({ kind: "strip", id: "timing", row: 2, from: cash, amount: -timing.amount, ev: "calculated", name: "Timing", value: formatBillions(timing.amount), source: timingSource, tear: "none", cut: { of: costs.amount > 0 && cash > profit ? "costs" : "profit", at: cash } });
    }
    if (stage >= 3 && timing.amount > 0) {
      items.push(
        { kind: "strip", id: "timing", row: 0, from: middle, amount: timing.amount, ev: "calculated", name: "Timing", value: `+${formatBillions(timing.amount)}`, source: timingSource, tear: "none", enter: "drop", afterTape: true },
        { kind: "tape", id: "tape-timing", row: 0, at: middle, delay: 300 },
      );
    }
    return { unit: "billions", ...scale, rows: 3, items };
  };

  const words = morePhrase(cash, profit);
  const right = cashAnswer(cash, profit);
  const wear = costs.lines.filter((line) => /depreciation|stock-based|share-based/u.test(line.id)).reduce((sum, line) => sum + line.amount, 0);
  const onlyCosts = costs.lines.every((line) => line.semanticRole === "non-cash-effect");
  const costText = onlyCosts
    ? "Some costs lower profit but no cash leaves this year, like wear on equipment bought earlier."
    : `Some items change profit but no cash moves this year.${isMost(wear, costs.amount) ? " Most of it is wear on equipment bought earlier, and pay given in shares." : ""}`;
  const steps: Step[] = [
    {
      id: "start",
      say: [say`${name}’s profit was ${billions(profit, "reported", profitSource)}. That is what it earned, written down on paper. ${right === null ? "Now look at the cash." : "Did the same amount of cash arrive?"}`],
      ...(right === null ? {} : { guess: { choices: cashChoices, right } }),
      button: "Unroll the cash",
      icon: "roll",
      scene: scene(0),
    },
    {
      id: "cash",
      say: [
        say`Running the business brought in ${billions(cash, "reported", cashSource)} of cash, ${words.words}.`,
        say`This is ${term("operating cash flow")}.${words.longer ? ` Why is it ${words.longer}?` : ""}`,
      ],
      told: true,
      button: costs.amount >= 0 ? "Tape on costs that used no cash" : "Cut off gains that brought no cash",
      icon: costs.amount >= 0 ? "tape" : "cut",
      scene: scene(1),
    },
    {
      id: "costs",
      say: [
        costs.amount >= 0
          ? say`${costText} Put ${billions(costs.amount, "calculated", costSource)} back.`
          : say`Some gains raise profit but no cash arrives this year. Take ${billions(-costs.amount, "calculated", costSource)} off.`,
      ],
      button: timing.amount < 0 ? "Cut off the timing gap" : "Tape on the timing gap",
      icon: timing.amount < 0 ? "cut" : "tape",
      scene: scene(2),
    },
    {
      id: "timing",
      say: [
        say`Some money is counted in one year and moves in another. That ${timing.amount < 0 ? "takes off" : "adds"} ${billions(Math.abs(timing.amount), "calculated", timingSource)}, and the two strips match.`,
      ],
      button: "Check yourself",
      scene: scene(3),
    },
    {
      id: "check",
      say: [],
      check: {
        question: say`Can a company show a profit while less cash than that comes in?`,
        choices: ["Yes", "No"],
        answer: 0,
        yes: "Yes. Profit counts a sale when it is made. The cash can arrive later.",
        no: "It can. Profit counts a sale when it is made, and the cash can arrive later.",
      },
      button: "Finish",
      scene: scene(4),
    },
    appleSay(input.apple, company, scene(4), (apple) => {
      const from = chainSources(apple, "apple-");
      const sentence = operatingSentence(apple, from.reported("cash", "Operating cash flow"));
      Object.assign(book.sources, from.book.sources);
      return sentence;
    }),
  ];
  return withRounding({ company, question: input.question, sources: book.sources, steps }, [{ terms: [profit, costs.amount, timing.amount], total: cash }]);
}

/* ---------------- Lesson 7 ---------------- */

/** Reported lines that show where the cash went; 0 when the statement has no such line. */
export function cashUses(presentation: CashActivityPresentation) {
  const lines = presentation.activities.flatMap((activity) => activity.lines);
  const spent = (test: RegExp) => lines.filter((line) => test.test(line.id) && line.amount < 0).reduce((sum, line) => sum - line.amount, 0);
  return { buybacks: spent(/repurchase/u), dividends: spent(/dividend/u) };
}

export function activityPlan(input: {
  company: Company;
  chain: CashChain;
  apple: CashChain | null;
  presentation: CashActivityPresentation;
  /** How this company's statement names the assets it bought. */
  equipment: string;
  question: string;
}): LessonPlan | null {
  const { chain, company, equipment } = input;
  const name = shortName(company.name);
  const cash = value(chain.cash.activityEvidence.operating);
  const investing = value(chain.cash.activityEvidence.investing);
  const financing = value(chain.cash.activityEvidence.financing);
  const exchange = chain.exchangeRateEffect ? value(chain.exchangeRateEffect) : 0;
  const change = value(chain.cash.activityEvidence.reportedChange);
  const beginning = value(chain.cash.activityEvidence.beginningBalance);
  const spentOnEquipment = Math.abs(value(chain.cash.freeCashFlow.inputs[1]));
  const { buybacks, dividends } = cashUses(input.presentation);

  // Nothing is drawn unless the statement's own lines add up, to the dollar.
  if (cash + investing + financing + exchange !== change) return null;
  const left = cash + investing;
  if (cash <= 0 || left <= 0) return null;
  const short = left + financing < 0;

  const { book, reported, calculated } = chainSources(chain);
  const cashSource = reported("cash", "Operating activities");
  const investingSource = reported("investing", "Investing activities");
  const financingSource = reported("financing", "Financing activities");
  const changeSource = reported("change", "Change in cash");
  const leftSource = calculated("left", "Operating activities plus investing activities");
  const equipmentSource = reported("equipment", capital(equipment));
  const exchangeSource = exchange ? reported("exchange", "Effect of exchange rates on cash") : undefined;
  const beginSource = reported("beginning", "Cash at the start of the year");

  const scale = scaleFor(Math.max(cash, left, left + Math.max(0, financing)));
  const base = { unit: "billions" as const, ...scale, rows: 3 };
  const whole: StripItem = {
    kind: "strip", id: "main", row: 0, from: 0, amount: cash, ev: "reported", name: "Cash from running the business", value: formatBillions(cash), source: cashSource, enter: "unroll",
  };
  const afterInvesting: StripItem = {
    ...whole, amount: Math.min(cash, left), ev: "calculated", name: "After investing", value: formatBillions(left), source: leftSource, tear: "left",
  };
  // "After investing" is worked out by FinPath, but the paper is still the reported strip: it stays white.
  const investingItems: SceneItem[] =
    investing < 0
      ? [{ kind: "strip", id: "investing", row: 1, from: left, amount: -investing, ev: "reported", name: "Investing", value: formatBillions(investing), source: investingSource, tear: "right", tilt: 0.5, cut: { of: "main", at: left } }]
      : [
          { kind: "strip", id: "investing", row: 0, from: cash, amount: investing, ev: "reported", name: "Investing", value: formatSignedBillions(investing), source: investingSource, tear: "right", enter: "drop", afterTape: true },
          { kind: "tape", id: "tape-investing", row: 0, at: cash, delay: 300 },
        ];

  const uses = { equipment: spentOnEquipment, shareholders: buybacks + dividends, kept: Math.max(0, change) };
  const right = whereAnswer(cash, uses);
  const shareholderText: Rich =
    financing < 0 && isMost(buybacks, -financing)
      ? say` Most of it, ${billions(buybacks, "reported", reported("buybacks", "Buying back its own shares"))}, went to shareholders, by buying back ${name}’s own shares.`
      : say``;
  const payouts = financing < 0 && buybacks > 0 && dividends > 0 && isMost(buybacks + dividends, -financing) ? ", mostly dividends and buying back shares" : "";

  const start: Step = {
    id: "start",
    say: [say`Running the business brought in ${billions(cash, "reported", cashSource)} of cash. ${right === null ? "Follow it through the year." : "Where do you think most of it went?"}`],
    ...(right === null ? {} : { guess: { choices: whereChoices, right } }),
    button: investing < 0 ? "Cut off investing" : "Tape on investing",
    icon: investing < 0 ? "cut" : "tape",
    scene: { ...base, items: [whole] },
  };
  const invested: Step = {
    id: "invest",
    say: [
      investing >= 0
        ? say`${term("Investing")} brought in ${billions(investing, "reported", investingSource)}: more securities were sold or came due than were bought.`
        : isMost(spentOnEquipment, -investing)
          ? say`${term("Investing")} used ${billions(-investing, "reported", investingSource)}. Most of it, ${billions(spentOnEquipment, "reported", equipmentSource)}, was ${equipment}.`
          : say`${term("Investing")} used ${billions(-investing, "reported", investingSource)}: equipment, buildings, and buying or selling securities.`,
    ],
    told: right === 0,
    button: short ? "Measure financing" : financing < 0 ? "Cut off financing" : "Tape on financing",
    ...(short ? {} : { icon: financing < 0 ? ("cut" as const) : ("tape" as const) }),
    scene: { ...base, items: [investing < 0 ? afterInvesting : whole, ...investingItems] },
  };

  const topAfter = investing < 0 ? afterInvesting : { ...whole, tear: "left" as const };
  const exchangeText = (moved: number): Rich =>
    exchange ? say` ${billions(Math.abs(exchange), "reported", exchangeSource)} of it came from exchange rates.` : moved === 0 ? say`` : say``;
  let middle: Step[];
  let end: Scene;
  if (short) {
    const needed = -financing;
    // What financing takes beyond the strip comes out of cash it already had. With the
    // exchange-rate line this is exactly the reported fall in cash.
    const had = -change;
    const chalk: StripItem = { kind: "strip", id: "need", row: 2, from: 0, amount: needed, ev: "reported", look: "chalk", tear: "none", name: "Financing needs", value: formatBillions(needed), source: financingSource, enter: "drop", label: "right" };
    end = {
      ...base,
      items: [
        ...investingItems.map((item) => ("cut" in item ? { ...item, cut: undefined } : item)),
        { kind: "strip", id: "financing", row: 2, from: 0, amount: needed, ev: "reported", name: "Financing", value: formatBillions(financing), source: financingSource, tear: "left", tilt: -0.4, enter: "drop" },
        { kind: "caption", id: "end", row: 0, at: 0, place: "middle", big: true, ev: "reported", value: formatBillions(change), source: changeSource, marked: true, text: "change in cash", delay: 500 },
      ],
    };
    middle = [
      {
        id: "need",
        like: ["finance", "invest"],
        say: [say`${term("Financing")} used ${billions(needed, "reported", financingSource)}${payouts}. But only ${billions(left, "calculated", leftSource)} is left. The strip is too short.`],
        button: "Tape on cash it already had",
        icon: "tape",
        scene: { ...base, items: [topAfter, ...investingItems, chalk] },
      },
      {
        id: "had",
        like: ["finance", "invest"],
        say: [say`${name} started the year with ${billions(beginning, "reported", beginSource)} in cash. It used ${billions(had, "reported", changeSource)} of that, and now the strip is long enough.`],
          button: "Cut off financing",
        icon: "cut",
        scene: {
          ...base,
          items: [
            { ...topAfter, name: undefined, value: undefined, source: undefined, silent: true },
            { kind: "strip", id: "had", row: 0, from: left, amount: had, ev: "reported", name: "From cash it already had", phoneName: "Cash it had", value: formatBillions(had), source: changeSource, tear: "right", enter: "drop", afterTape: true },
            { kind: "tape", id: "tape-had", row: 0, at: left, delay: 300 },
            ...investingItems,
          ],
        },
      },
      {
        id: "end",
        like: ["finance"],
        say: [say`Nothing is left. Over the year ${name}’s cash fell by ${billions(had, "reported", changeSource)}, and ${name} reports the same number.${exchangeText(change)}`],
          told: right === 1 || right === 2,
        button: "Check yourself",
        scene: end,
      },
    ];
  } else {
    const after = left + financing;
    const financingItems: SceneItem[] =
      financing < 0
        ? [{ kind: "strip", id: "financing", row: 2, from: after, amount: -financing, ev: "reported", name: "Financing", value: formatBillions(financing), source: financingSource, tear: "left", tilt: -0.4, cut: { of: "main", at: after } }]
        : [
            { kind: "strip", id: "financing", row: 0, from: left, amount: financing, ev: "reported", name: "Financing", value: formatSignedBillions(financing), source: financingSource, tear: "right", enter: "drop", afterTape: true },
            { kind: "tape", id: "tape-financing", row: 0, at: left, delay: 300 },
          ];
    const leftover = (marked: boolean): StripItem => ({
      ...whole, amount: Math.max(0, financing < 0 ? change : left), ev: "reported", name: "What’s left", value: formatSignedBillions(change), source: changeSource, tear: "none", marked,
    });
    const items = (marked: boolean): SceneItem[] => [leftover(marked), ...investingItems, ...financingItems];
    end = { ...base, items: items(true) };
    middle = [
      {
        id: "finance",
        like: ["end", "need"],
        say: [
          financing < 0
            ? say`${term("Financing")} used ${billions(-financing, "reported", financingSource)}${shareholderText.length ? "." : `${payouts}.`}${shareholderText}`
            : say`${term("Financing")} brought in ${billions(financing, "reported", financingSource)}, more borrowed or raised than paid out.`,
        ],
        told: right === 1 || right === 2,
        button: "Mark what’s left",
        icon: "mark",
        scene: { ...base, items: items(false) },
      },
      {
        id: "end",
        like: ["finance"],
        say: [
          say`${barelyVisible(change, cash) ? "A sliver is left" : "What’s left"}: ${billions(change, "reported", changeSource)}. That is how much ${name}’s cash grew over the year. ${name} reports the same number.${exchangeText(change)}`,
        ],
          button: "Check yourself",
        scene: end,
      },
    ];
  }

  const steps: Step[] = [
    start,
    invested,
    ...middle,
    {
      id: "check",
      say: [],
      check: {
        question: say`${buybacks > 0 ? `${name} buys back its own shares.` : "A company buys back its own shares."} Which piece is that in?`,
        choices: ["Investing", "Financing"],
        answer: 1,
        yes: "Yes. Paying shareholders is financing.",
        no: "It sounds like investing, but paying shareholders belongs to financing.",
      },
      button: "Finish",
      scene: end,
    },
    appleSay(input.apple, company, end, (apple) => {
      const from = chainSources(apple, "apple-");
      const sentence = activitySentence(apple, {
        investing: from.reported("investing", "Investing activities"),
        financing: from.reported("financing", "Financing activities"),
      });
      Object.assign(book.sources, from.book.sources);
      return sentence;
    }),
  ];
  // With an exchange-rate line, that line is part of the sum: the difference it makes is not rounding.
  const rates = exchange ? [exchange] : [];
  return withRounding({ company, question: input.question, sources: book.sources, steps }, [
    { terms: [cash, investing], total: left },
    { terms: [left, financing, ...rates], total: change },
    { terms: [cash, investing, financing, ...rates], total: change },
  ]);
}

/* ---------------- Lesson 8 ---------------- */

export function freeCashPlan(input: { company: Company; chain: CashChain; equipment: string; question: string }): LessonPlan | null {
  const { chain, company, equipment } = input;
  const name = shortName(company.name);
  const cash = value(chain.cash.operatingCashFlow);
  const spent = Math.abs(value(chain.cash.freeCashFlow.inputs[1]));
  const free = chain.cash.freeCashFlow.calculation.exactResult;
  const profit = value(chain.netIncome);
  if (cash <= 0 || free <= 0 || cash - spent !== free || profit <= 0) return null;

  const { book, reported, calculated } = chainSources(chain);
  const cashSource = reported("cash", "Operating cash flow");
  const spentSource = reported("spent", capital(equipment));
  const freeSource = calculated("free", `Operating cash flow minus ${equipment}, ${yearSpan(chain.filing)}`);
  const profitSource = reported("profit", "Net income");
  const scale = scaleFor(Math.max(cash, profit));
  const scene = (stage: 0 | 1 | 2 | 3): Scene => ({
    unit: "billions",
    ...scale,
    rows: 3,
    items: [
      {
        kind: "strip", id: "main", row: 0, from: 0, amount: stage ? free : cash, ev: stage >= 2 ? "calculated" : "reported",
        name: stage >= 2 ? "Free cash flow" : stage ? "What’s left" : "Cash from running the business",
        ...(stage === 1 ? {} : { value: formatBillions(stage ? free : cash), source: stage ? freeSource : cashSource }),
        tear: stage ? "left" : "both", marked: stage === 2, enter: "unroll",
      },
      ...(stage >= 1
        ? [{ kind: "strip", id: "spent", row: 1, from: free, amount: spent, ev: "reported", name: "Property and equipment", value: formatBillions(spent), source: spentSource, tear: "right", tilt: 0.5, cut: { of: "main", at: free } } satisfies StripItem]
        : []),
      ...(stage >= 3
        ? [{ kind: "strip", id: "profit", row: 2, from: 0, amount: profit, ev: "reported", name: "Profit, same year", value: formatBillions(profit), source: profitSource, enter: "unroll" } satisfies StripItem]
        : []),
    ],
  });

  const right = sizeAnswer(spent, cash);
  const piece = piecePhrase(spent, cash);
  const compared = lengthPhrase(free, profit);
  const steps: Step[] = [
    {
      id: "start",
      say: [
        say`${name}’s business brought in ${billions(cash, "reported", cashSource)} of cash. Some of it has to go back into ${company.ticker === "AAPL" ? "shops, offices and machines" : equipment}. ${right === null ? "Cut that piece off." : "How big is that piece?"}`,
      ],
      ...(right === null ? {} : { guess: { choices: sizeChoices, right } }),
      button: "Cut off what it had to buy",
      icon: "cut",
      scene: scene(0),
    },
    {
      id: "spent",
      say: [say`Property and equipment took ${billions(spent, "reported", spentSource)}${piece ? `, ${piece}` : ""}.`],
      told: true,
      button: "Name what’s left",
      scene: scene(1),
    },
    {
      id: "free",
      say: [
        say`The rest is ${term("free cash flow")}: ${billions(free, "calculated", freeSource)}. The strip turns blue because this isn’t a line in ${name}’s cash flow statement. FinPath worked it out.`,
      ],
      button: "Compare with profit",
      icon: "roll",
      scene: scene(2),
    },
    {
      id: "profit",
      say: [
        say`Next to profit from the same year, ${billions(profit, "reported", profitSource)}, it is ${compared}. ${
          free >= profit ? "In another company, or another year, it could be much shorter." : isMost(spent, Math.max(1, cash - profit + spent)) ? "What it bought makes the difference." : "Another year could look different."
        }`,
      ],
      button: "Check yourself",
      scene: scene(3),
    },
    {
      id: "check",
      say: [],
      check: {
        question: say`Which of these is a line in ${name}’s cash flow statement?`,
        choices: ["Cash from running the business", "Free cash flow"],
        answer: 0,
        yes: "Yes. White paper is the company’s own number. Blue paper is FinPath’s sum.",
        no: "Look at its colour. Blue paper is worked out by FinPath.",
      },
      button: "Finish",
      scene: scene(3),
    },
    {
      id: "say",
      say: [],
      line: say`After buying property and equipment, ${name} had ${billions(free, "calculated", freeSource)} of free cash flow in FY${String(chain.filing.fiscalYear)}.`,
      button: "Print line 3 of your checkup",
      icon: "print",
      scene: scene(3),
    },
  ];
  return withRounding({ company, question: input.question, sources: book.sources, steps }, [{ terms: [cash, -spent], total: free }]);
}

