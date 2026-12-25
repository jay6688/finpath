// Lessons 1-3: how it makes money.
import { howItGetsPaid, payerTickets } from "../../components/v3/business-sentences.ts";
import { formatBillions } from "../../components/v3/format.ts";
import type { BusinessModelData, LatestRevenue } from "@/lib/v3-data";
import { formatRevenueGrowthRate, type RevenueGrowthRow } from "../history-insight.ts";
import { scaleFor, type Scene, type SceneItem, type StripItem } from "../paper-scene.ts";
import { businessLine } from "./lines.ts";
import { withRounding } from "./rounding.ts";
import type { LessonPlan, Rich, Step } from "./types.ts";
import { largestIndex, longerAnswer, longerChoices, yearsSentence } from "./words.ts";
import { billions, calculatedSource, capital, figure, inWords, reportedSource, say, shortName, sourceBook, term, yearSpan } from "./write.ts";

export type AvailableRevenue = Extract<LatestRevenue, { state: "available" }>;
type Growth = Extract<RevenueGrowthRow, { state: "available" }>;

/* ---------------- Lesson 1 ---------------- */

export function businessModelPlan(data: BusinessModelData, question: string): LessonPlan {
  const { profile, trace } = data.selected;
  const name = shortName(profile.company.name);
  const book = sourceBook();
  const tickets = payerTickets(profile, trace);
  const count = tickets.length;
  const fact = data.revenue.state === "available" ? data.revenue.fact : null;
  const revenueSource = fact ? book.add("revenue", reportedSource(profile.company.name, `Revenue, ${yearSpan(fact)}`, fact)) : undefined;

  const pile = (shown: number): Scene => ({
    unit: "billions",
    ...scaleFor(1),
    noRuler: true,
    rows: Math.max(4, count),
    items: tickets.slice(0, shown).map((ticket, row) => ({ kind: "ticket", id: `payer-${row}`, row, name: ticket.name, detail: ticket.detail })),
  });

  const steps: Step[] = tickets.map((ticket, index) => ({
    id: `payer-${index}`,
    like: ["payer-last"],
    say: [
      index === 0
        ? say`${capital(inWords(count))} kinds of payers send money to ${name}. First: ${ticket.sentence}`
        : say`${capital(ticket.sentence)}`,
    ],
    button: index === count - 1 ? (fact ? "Tape them together" : "Check yourself") : index === count - 2 ? "Add the last payer" : "Add the next payer",
    ...(index === count - 1 && fact ? { icon: "tape" as const } : {}),
    scene: pile(index + 1),
  }));

  let last = pile(count);
  if (fact) {
    const share = fact.value / count;
    last = {
      unit: "billions",
      ...scaleFor(fact.value),
      rows: 1,
      middle: true,
      items: [
        ...tickets.map((_, index): SceneItem => ({
          kind: "strip",
          id: `payer-${index}`,
          row: 0,
          from: index * share,
          amount: share,
          ev: "reported",
          silent: true,
          tear: index === 0 ? "left" : index === count - 1 ? "right" : "none",
        })),
        ...tickets.slice(1).map((_, index): SceneItem => ({ kind: "join", id: `join-${index}`, row: 0, at: (index + 1) * share, delay: 700 })),
        {
          kind: "caption",
          id: "total",
          row: 0,
          at: 0,
          place: "under",
          big: true,
          ev: "reported",
          value: formatBillions(fact.value),
          source: revenueSource,
          marked: true,
          text: "in one year",
          delay: 700,
        },
      ],
    };
    steps.push({
      id: "together",
      say: [
        say`Together they make one year of sales, ${billions(fact.value, "reported", revenueSource)}. ${name}’s filing doesn’t say how much each path brings in, so FinPath draws them the same size and marks the joins with a question mark.`,
      ],
      button: "Check yourself",
      scene: last,
    });
  }
  steps.push(
    {
      id: "check",
      say: [],
      check: {
        question: say`Which of these payments repeats by itself?`,
        choices: ["Buying something once", "A subscription or a membership", "Neither"],
        answer: 1,
        yes: "Yes. A subscription or a membership is paid again every month or year.",
        no: "Think of who pays again without choosing something new: people with a subscription or a membership.",
      },
      button: "Finish",
      scene: last,
    },
    { id: "say", say: [], line: say`${howItGetsPaid(profile)}`, scene: last },
  );
  return { company: profile.company, question, sources: book.sources, steps };
}

/* ---------------- Lesson 2 ---------------- */

/** Three strips under each other. `ticker` decides whose sentence ends the lesson. */
export function revenuePlan(entries: LatestRevenue[], ticker: string, question: string): LessonPlan | null {
  const selected = entries.find((entry) => entry.company.ticker === ticker);
  const shown = entries.filter((entry): entry is AvailableRevenue => entry.state === "available");
  if (!selected || shown.length === 0) return null;
  const book = sourceBook();
  const names = entries.map((entry) => shortName(entry.company.name));
  const amounts = new Map(shown.map((entry) => [entry.company.ticker, entry.latest.value]));
  const sources = new Map(
    shown.map((entry) => [
      entry.company.ticker,
      book.add(entry.company.ticker, reportedSource(entry.company.name, `Revenue, ${yearSpan(entry.latest)}`, entry.latest)),
    ]),
  );
  const largest = shown.length === entries.length ? largestIndex(shown.map((entry) => entry.latest.value)) : null;
  const scale = scaleFor(Math.max(...amounts.values()));

  const scene = (unrolled: number, marked: string | null): Scene => {
    let seen = 0;
    return {
      unit: "billions",
      ...scale,
      rows: entries.length,
      items: entries.map((entry, row): SceneItem => {
        const id = entry.company.ticker;
        if (entry.state !== "available") return { kind: "unchecked", id, row, name: names[row], reason: "not available yet" };
        seen += 1;
        if (seen > unrolled) return { kind: "waiting", id: `${id}-roll`, row, name: names[row] };
        return {
          kind: "strip",
          id,
          row,
          from: 0,
          amount: entry.latest.value,
          ev: "reported",
          name: names[row],
          value: formatBillions(entry.latest.value),
          source: sources.get(id),
          marked: marked === id,
          enter: "unroll",
        };
      }),
    };
  };

  const amount = (entry: AvailableRevenue) => billions(entry.latest.value, "reported", sources.get(entry.company.ticker));
  const short = (entry: AvailableRevenue) => shortName(entry.company.name);
  const top = largest === null ? null : shown[largest];
  const steps: Step[] = [
    {
      id: "start",
      say: [
        largest === null
          ? say`${capital(inWords(shown.length))} companies you know. Each strip is the money customers paid in one year.`
          : say`${capital(inWords(shown.length))} companies you know. Which one took in the most money from customers in its latest year?`,
      ],
      ...(largest === null ? {} : { guess: { choices: names, right: largest, names: true } }),
      button: `Unroll ${short(shown[0])}`,
      icon: "roll",
      scene: scene(0, null),
    },
    ...shown.map((entry, index): Step => {
      const isLast = index === shown.length - 1;
      const first = index === 0 ? say` That is its ${term("revenue")}: money from sales, before any costs come out.` : "";
      const most =
        isLast && top
          ? top === entry
            ? `, the most of the ${inWords(shown.length)}.`
            : `. ${short(top)} took in the most of the ${inWords(shown.length)}.`
          : ".";
      return {
        id: `unroll-${entry.company.ticker}`,
        say: [
          say`${short(entry)} took in ${amount(entry)}${most}${first}`,
          ...(isLast ? [say`A longer strip isn’t automatically a better business. We haven’t taken out a single cost yet.`] : []),
        ],
        told: isLast,
        button: isLast ? "Check yourself" : `Unroll ${short(shown[index + 1])}`,
        ...(isLast ? {} : { icon: "roll" as const }),
        scene: scene(index + 1, index === 0 && !isLast ? entry.company.ticker : isLast ? (top?.company.ticker ?? null) : null),
      };
    }),
    {
      id: "check",
      say: [],
      check: {
        question: say`What does the longest strip tell you about its company?`,
        choices: ["It took in the most from customers", "It made the most profit", "It is the best of the three"],
        answer: 0,
        yes: "Yes. Revenue is money in, before any cost comes out.",
        no: "This strip can’t tell you that. It only shows money from customers, before any cost.",
      },
      button: "Finish",
      scene: scene(shown.length, top?.company.ticker ?? null),
    },
  ];
  steps.push(
    selected.state === "available"
      ? {
          id: "say",
          say: [],
          line: say`In FY${String(selected.latest.fiscalYear)}, ${short(selected)} took in ${amount(selected)}.`,
          scene: scene(shown.length, ticker),
        }
      : { id: "say", say: [say`${shortName(selected.company.name)}’s revenue isn’t available right now, so there is no sentence for it here.`], scene: scene(shown.length, null) },
  );
  return { company: selected.company, question, sources: book.sources, steps };
}

/* ---------------- Lesson 3 ---------------- */

export const latestGrowth = (entry: AvailableRevenue): Growth | null =>
  entry.growth.filter((row): row is Growth => row.state === "available").at(-1) ?? null;

export function growthPlan(entry: AvailableRevenue, opener: string, question: string): LessonPlan | null {
  const row = latestGrowth(entry);
  if (!row || row.absoluteChange === 0) return null;
  const name = shortName(entry.company.name);
  const book = sourceBook();
  const now = row.current.value;
  const before = row.previous.value;
  const change = row.absoluteChange;
  const grew = change > 0;
  const percent = row.percentageChange;
  const nowYear = `FY${row.fiscalYear}`;
  const beforeYear = `FY${row.previous.fiscalYear}`;
  const nowSource = book.add("now", reportedSource(entry.company.name, `Revenue, ${yearSpan(row.current)}`, row.current));
  const beforeSource = book.add("before", reportedSource(entry.company.name, `Revenue, ${yearSpan(row.previous)}`, row.previous));
  const changeSource = book.add("change", calculatedSource(entry.company.name, `${nowYear} revenue minus ${beforeYear} revenue`, row.current));
  const rateSource = book.add("rate", calculatedSource(entry.company.name, `(${nowYear} revenue − ${beforeYear} revenue) ÷ ${beforeYear} revenue`, row.current));
  const rate = formatRevenueGrowthRate(percent);
  const rateFigure = figure(rate.replace(/^\+/u, ""), "calculated", rateSource);

  const largest = Math.max(now, before);
  const scale = scaleFor(largest);
  const last: StripItem = { kind: "strip", id: "before", row: 0, from: 0, amount: before, ev: "reported", name: `${beforeYear}, the year before`, value: formatBillions(before), source: beforeSource, enter: "unroll" };
  const missing: StripItem = {
    kind: "strip",
    id: "extra",
    row: 1,
    from: now,
    amount: Math.abs(change),
    ev: "calculated",
    look: "chalk",
    tear: "none",
    name: "Less than last year",
    value: formatBillions(change),
    source: changeSource,
    enter: "drop",
  };
  const compare = (stage: 0 | 1 | 2): Scene => ({
    unit: "billions",
    ...scale,
    rows: 3,
    items: [
      last,
      ...(stage >= 1
        ? [
            {
              kind: "strip",
              id: "now",
              row: 1,
              from: 0,
              amount: stage === 2 && grew ? before : now,
              ev: "reported",
              name: stage === 2 && grew ? `${nowYear}, without the extra` : nowYear,
              ...(stage === 2 && grew ? {} : { value: formatBillions(now), source: nowSource }),
              tear: stage === 2 && grew ? "left" : "both",
              enter: "unroll",
            } satisfies StripItem,
          ]
        : []),
      ...(stage === 2
        ? [
            grew
              ? ({ kind: "strip", id: "extra", row: 2, from: before, amount: change, ev: "calculated", name: "The extra", value: `+${formatBillions(change)}`, source: changeSource, tear: "right", tilt: 0.4, cut: { of: "now", at: before, row: 1 } } satisfies StripItem)
              : missing,
          ]
        : []),
    ],
  });

  // The same two strips on a scale where last year is 100.
  const asPercent = (amount: number) => (amount / before) * 100;
  const folded: Scene = {
    unit: "percent",
    max: asPercent(scale.max),
    step: 10,
    minor: 5,
    rows: 3,
    items: [
      { ...last, amount: 100, name: `${beforeYear}, folded into 100`, value: undefined, source: undefined, look: "folds" },
      grew
        ? { kind: "strip", id: "extra", row: 1, from: 0, amount: Math.abs(percent), ev: "calculated", name: "The extra", value: rate.replace(/^\+/u, ""), source: rateSource, look: "folds", tear: "right", marked: true }
        : { ...missing, from: 100 - Math.abs(percent), amount: Math.abs(percent), value: rate, source: rateSource, marked: true },
    ],
  };

  const years = entry.growth.filter((item): item is Growth => item.state === "available").slice(-4);
  const series = years.length > 1 ? [years[0].previous, ...years.map((item) => item.current)] : [];
  const yearsScale = scaleFor(Math.max(...series.map((fact) => fact.value), 1));
  const history: Scene | null =
    series.length === years.length + 1
      ? {
          unit: "billions",
          ...yearsScale,
          rows: series.length,
          items: series.flatMap((fact, index): SceneItem[] => {
            const growth = index > 0 ? years[index - 1] : null;
            const source = book.add(`year-${fact.fiscalYear}`, reportedSource(entry.company.name, `Revenue, ${yearSpan(fact)}`, fact));
            return [
              {
                kind: "strip",
                id: index === series.length - 1 ? "now" : index === series.length - 2 ? "before" : `year-${fact.fiscalYear}`,
                row: index,
                from: 0,
                amount: fact.value,
                ev: "reported",
                name: `FY${fact.fiscalYear}`,
                value: formatBillions(fact.value),
                source,
                inline: true,
                enter: "grow",
                delay: index * 110,
              },
              ...(growth
                ? [
                    {
                      kind: "chip" as const,
                      id: `change-${fact.fiscalYear}`,
                      row: index,
                      at: fact.value,
                      ev: "calculated" as const,
                      name: `FY${fact.fiscalYear}, change from the year before`,
                      value: formatRevenueGrowthRate(growth.percentageChange),
                      source: book.add(`rate-${fact.fiscalYear}`, calculatedSource(entry.company.name, `Change from FY${growth.previous.fiscalYear} to FY${fact.fiscalYear}`, fact)),
                      delay: 700 + index * 110,
                    },
                  ]
                : []),
            ];
          }),
        }
      : null;
  const direction = yearsSentence(years.map((item) => ({ fiscalYear: item.fiscalYear, percent: item.percentageChange })));
  const right = longerAnswer(now, before);
  const about = Math.round(Math.abs(percent));
  const parts = about < 1 ? "less than one of them" : about === 1 ? "about one of them" : `about ${about} of them`;
  const longer = grew ? "longer" : "shorter";

  const line: Rich = businessLine(
    { opener, revenue: now, fiscalYear: row.fiscalYear, growthPercent: percent },
    { revenue: nowSource, growth: rateSource },
  );
  const steps: Step[] = [
    {
      id: "start",
      say: [
        say`This is what customers paid ${name} in ${beforeYear}: ${billions(before, "reported", beforeSource)}. ${right === null ? `Now unroll ${nowYear} under it.` : `Will the strip for ${nowYear} be longer or shorter?`}`,
      ],
      ...(right === null ? {} : { guess: { choices: longerChoices, right } }),
      button: "Unroll the next year",
      icon: "roll",
      scene: compare(0),
    },
    {
      id: "now",
      say: [say`${nowYear}: ${billions(now, "reported", nowSource)}, so it is ${longer}.`, say`Lay one under the other and the difference is easy to see.`],
      told: true,
      button: grew ? "Cut off the extra" : "Mark what is missing",
      icon: grew ? "cut" : "mark",
      scene: compare(1),
    },
    {
      id: "extra",
      say: [
        grew
          ? say`The extra piece is ${billions(change, "calculated", changeSource)}. Is that a lot? You can’t tell from the piece alone.`
          : say`The missing piece is ${billions(Math.abs(change), "calculated", changeSource)}. Is that a lot? You can’t tell from the piece alone.`,
      ],
      button: `Measure it with ${beforeYear}`,
      scene: compare(2),
    },
    {
      id: "fold",
      say: [
        say`Fold the ${beforeYear} strip into 100 equal parts. The ${grew ? "extra" : "missing piece"} covers ${parts}. That is ${term("revenue growth")}: ${rateFigure}.`,
      ],
      button: history && direction ? "Look at more years" : "Check yourself",
      scene: folded,
    },
    ...(history && direction
      ? [{ id: "years", say: [say`One year doesn’t make a direction. ${direction}`], button: "Check yourself", scene: history } satisfies Step]
      : []),
    {
      id: "check",
      say: [],
      check: {
        question: say`A shop sold $200 last year and $220 this year. How much did it grow?`,
        choices: ["10%", "20%", "110%"],
        answer: 0,
        yes: "Yes. The extra $20 is 10 of last year’s 100 parts.",
        no: "Take the extra, $20, and measure it against last year’s $200.",
      },
      button: "Finish",
      scene: folded,
    },
    { id: "say", say: [], line, button: "Print it on your checkup", icon: "print", scene: folded },
  ];
  return withRounding({ company: entry.company, question, sources: book.sources, steps }, [{ terms: [now, -before], total: change, gap: true }]);
}

