// Lessons 9-11: what it owns and what it owes.
import { formatBillions, formatDate, formatExactUsd } from "../../components/v3/format.ts";
import type { ThreeStatementConnectionData } from "@/lib/three-statements";
import type { PositionEntry } from "@/lib/v3-data-b";
import { nonCurrentSecuritiesBasis } from "../balance-sheet-learning.ts";
import { scaleFor, type Scene, type SceneItem, type StripItem } from "../paper-scene.ts";
import { cashBorrowLine } from "./lines.ts";
import { withRounding } from "./rounding.ts";
import type { LessonPlan, Rich, Step } from "./types.ts";
import { owesAnswer, owesChoices } from "./words.ts";
import { billions, calculatedSource, capital, figure, inWords, reportedSource, say, shortName, sourceBook, term } from "./write.ts";

export type AvailablePosition = Extract<PositionEntry, { state: "available" }>;

/** Equity that includes owners of parts of its subsidiaries, not only its own shareholders. */
export function hasOtherOwners(entry: AvailablePosition): boolean {
  const { otherClaims, equity } = entry.balanceSheet.statement;
  return otherClaims.some((line) => line.value !== 0) || /Noncontrolling/iu.test(equity.taxonomyTag);
}

/* ---------------- Lesson 9 ---------------- */

export function balancePlan(entry: AvailablePosition, entries: PositionEntry[], question: string): LessonPlan | null {
  const s = entry.balanceSheet.statement;
  const name = shortName(entry.company.name);
  const assets = s.assets.value;
  const owed = s.liabilities.value;
  const equity = s.equity.value;
  const claims = s.otherClaims.filter((line) => line.value !== 0);
  // The two strips are only drawn when they are exactly as long as each other.
  if (assets !== owed + equity + s.otherClaims.reduce((sum, line) => sum + line.value, 0)) return null;
  if (owed < 0 || equity <= 0 || claims.some((line) => line.value < 0)) return null;

  const book = sourceBook();
  const date = formatDate(s.asOfDate);
  const owedKind = s.liabilities.evidenceKind === "reported" ? ("reported" as const) : ("calculated" as const);
  const owedSource = (item: AvailablePosition, key: string) => {
    const { statement } = item.balanceSheet;
    return book.add(
      key,
      statement.liabilities.evidenceKind === "reported"
        ? reportedSource(item.company.name, `Total liabilities, ${formatDate(statement.asOfDate)}`, statement)
        : calculatedSource(item.company.name, statement.liabilities.formula, statement),
    );
  };
  const ownedSource = (item: AvailablePosition, key: string) =>
    book.add(key, reportedSource(item.company.name, `Total assets, ${formatDate(item.balanceSheet.statement.asOfDate)}`, item.balanceSheet.statement));
  const assetsSource = ownedSource(entry, "assets");
  const liabilitiesSource = owedSource(entry, "liabilities");
  const equitySource = book.add("equity", reportedSource(entry.company.name, `${s.equity.reportedLabel}, ${date}`, s));
  const owners = hasOtherOwners(entry) ? "Shareholders and other owners" : "Shareholders";

  const scale = scaleFor(assets);
  const scene = (stage: 0 | 1 | 2): Scene => {
    const items: SceneItem[] = [
      { kind: "strip", id: "owned", row: 0, from: 0, amount: assets, ev: "reported", name: `Everything ${name} owned`, phoneName: `${name} owned`, value: formatBillions(assets), source: assetsSource, enter: "unroll" },
    ];
    if (stage >= 1) {
      items.push({ kind: "strip", id: "owed", row: 1, from: 0, amount: owed, ev: owedKind, name: "What it owed", phoneName: "Owed", value: formatBillions(owed), source: liabilitiesSource, tear: stage === 2 ? "left" : "both", enter: "unroll" });
    }
    if (stage >= 2) {
      let at = owed;
      items.push({ kind: "tape", id: "tape-rest", row: 1, at: owed, delay: 300 });
      for (const claim of claims) {
        items.push({ kind: "strip", id: claim.id, row: 1, from: at, amount: claim.value, ev: "reported", name: claim.reportedLabel, value: formatBillions(claim.value), tear: "none", enter: "drop", silent: true });
        at += claim.value;
      }
      items.push({ kind: "strip", id: "equity", row: 1, from: at, amount: equity, ev: "reported", name: owners, ...(hasOtherOwners(entry) ? { phoneName: "Its owners" } : {}), value: formatBillions(equity), source: equitySource, tear: "right", enter: "drop", marked: true, afterTape: true });
    }
    return { unit: "billions", ...scale, rows: 3, items };
  };

  const known = entries.filter((item): item is AvailablePosition => item.state === "available");
  const largest = Math.max(...known.flatMap((item) => [item.balanceSheet.statement.assets.value, item.balanceSheet.statement.liabilities.value]));
  const pairs: Scene = {
    unit: "billions",
    ...scaleFor(largest),
    rows: entries.length * 2,
    gap: 16,
    rowHeight: 66,
    items: entries.flatMap((item, index): SceneItem[] => {
      const short = shortName(item.company.name);
      const row = index * 2;
      if (item.state !== "available") return [{ kind: "unchecked", id: `${item.company.ticker}-owned`, row, name: short, reason: "not checked yet" }];
      const { assets: own, liabilities: owe } = item.balanceSheet.statement;
      return [
        { kind: "strip", id: `${item.company.ticker}-owned`, row, from: 0, amount: own.value, ev: "reported", name: `${short} owned`, phoneName: short, value: formatBillions(own.value), source: ownedSource(item, `${item.company.ticker}-assets`), enter: "grow", delay: index * 180 },
        { kind: "strip", id: `${item.company.ticker}-owed`, row: row + 1, from: 0, amount: owe.value, ev: owe.evidenceKind === "reported" ? "reported" : "calculated", name: "owed", value: formatBillions(owe.value), source: owedSource(item, `${item.company.ticker}-liabilities`), enter: "grow", delay: index * 180 + 90, snug: true },
      ];
    }),
  };
  const allOwnMore = known.every((item) => item.balanceSheet.statement.liabilities.value < item.balanceSheet.statement.assets.value);

  const right = owesAnswer(owed, assets);
  const steps: Step[] = [
    {
      id: "start",
      say: [
        say`On one day, ${date}, ${name} owned ${billions(assets, "reported", assetsSource)} of things, such as cash, buildings and money others owed it. ${right === null ? "Now unroll what it owed." : "How much did it owe?"}`,
      ],
      ...(right === null ? {} : { guess: { choices: owesChoices, right } }),
      button: "Unroll what it owed",
      icon: "roll",
      scene: scene(0),
    },
    {
      id: "owed",
      say: [say`On the same day it owed ${billions(owed, owedKind, liabilitiesSource)} to others${owed < assets ? ", less than it owned" : ""}.${owedKind === "calculated" ? " The strip is blue because FinPath added up the reported lines." : ""}`],
      told: true,
      button: "Tape on the rest",
      icon: "tape",
      scene: scene(1),
    },
    {
      id: "rest",
      say: [
        say`The rest, ${billions(assets - owed, claims.length ? "calculated" : "reported", equitySource)}, belongs to ${owners.toLowerCase()}. ${claims.length ? say`${billions(assets - owed - equity, "reported")} of it is a separate line, too thin to see here. ` : ""}Taped together, the two are always exactly as long as the first strip. That is why it’s called a ${term("balance sheet")}.`,
      ],
      button: known.length > 1 ? `Look at ${inWords(known.length)} companies` : "Check yourself",
      scene: scene(2),
    },
    ...(known.length > 1
      ? [
          {
            id: "pairs",
            say: [
              say`${capital(inWords(known.length))} companies, ${inWords(known.length)} snapshots from different days.${allOwnMore ? " In each pair, the space after the shorter strip is what belongs to shareholders and other owners." : ""}`,
            ],
            button: "Check yourself",
            scene: pairs,
          } satisfies Step,
        ]
      : []),
    {
      id: "check",
      say: [],
      check: {
        question: say`A company owns $100B and owes $60B. How much belongs to its owners?`,
        choices: ["$40B", "$60B", "$160B"],
        answer: 0,
        yes: "Yes. What it owns, minus what it owes.",
        no: "Take what it owes away from what it owns.",
      },
      button: "Finish",
      // The question has its own round numbers, so the desk keeps the pairs: a note about rounding here would sound like it is about them.
      scene: known.length > 1 ? pairs : scene(2),
    },
    {
      id: "say",
      say: [],
      line: say`On ${date}, ${name} owned ${billions(assets, "reported", assetsSource)} and owed ${billions(owed, owedKind, liabilitiesSource)}.`,
      scene: scene(2),
    },
  ];
  const others = claims.map((claim) => claim.value);
  return withRounding({ company: entry.company, question, sources: book.sources, steps }, [
    { terms: [owed, ...others, equity], total: assets },
    { terms: [owed, assets - owed], total: assets },
    { terms: [...others, equity], total: assets - owed },
  ]);
}

/* ---------------- Lesson 10 ---------------- */

export function cashDebtPlan(entry: AvailablePosition, question: string): LessonPlan | null {
  const p = entry.cashDebt;
  const s = entry.balanceSheet.statement;
  const name = shortName(entry.company.name);
  const cash = p.cashPosition.amount;
  const borrowed = p.borrowingPosition.amount;
  if (cash <= 0 || borrowed < 0) return null;
  const securities = p.cashAndSecuritiesStatus === "calculated" ? p.securityPositions.filter((item) => item.amount > 0) : [];
  const total = cash + securities.reduce((sum, item) => sum + item.amount, 0);
  if (securities.length > 0 && total !== p.cashAndSecuritiesPosition?.amount) return null;
  const longer = securities.filter((item) => item.horizon === "non-current");
  const longTotal = longer.reduce((sum, item) => sum + item.amount, 0);
  const basis = nonCurrentSecuritiesBasis(entry.company.ticker);

  const book = sourceBook();
  const date = formatDate(p.asOfDate);
  const cashSource = book.add("cash", reportedSource(entry.company.name, `${p.cashPosition.label}, ${date}`, s));
  const heldSource = securities.length
    ? book.add("held", calculatedSource(entry.company.name, ["Cash", ...securities.map((item) => item.label)].join(" + "), s))
    : cashSource;
  const securitiesSource = securities.length === 1
    ? book.add("securities", reportedSource(entry.company.name, `${securities[0].label}, ${date}`, s))
    : book.add("securities", calculatedSource(entry.company.name, securities.map((item) => item.label).join(" + "), s));
  const borrowedSource = book.add("borrowed", calculatedSource(entry.company.name, s.simpleBorrowings.formula, s));

  const largest = Math.max(total, borrowed);
  const scale = scaleFor(largest);
  const pieces: Array<{ id: string; name: string; phoneName?: string; amount: number; source: string }> = [
    { id: "cash", name: "Cash", amount: cash, source: cashSource },
    ...securities.map((item) => ({
      id: item.id,
      name: item.horizon === "non-current" ? (basis ? "Due in more than a year" : "Non-current securities") : basis ? "Due within a year" : "Short-term securities",
      ...(item.horizon === "non-current" && basis ? { phoneName: "Over a year" } : {}),
      amount: item.amount,
      source: book.add(item.id, reportedSource(entry.company.name, `${item.label}, ${date}`, s)),
    })),
  ];
  let small = 0;
  let at = 0;
  const held: SceneItem[] = pieces.flatMap((piece, index): SceneItem[] => {
    const from = at;
    at += piece.amount;
    // Neighbours that are too short for their own label take turns above and below.
    const label = piece.amount < 0.35 * largest ? ((small += 1) % 2 ? "above" : "below") : undefined;
    const strip: StripItem = {
      kind: "strip", id: piece.id, row: 0, from, amount: piece.amount, ev: "reported", name: piece.name, ...(piece.phoneName ? { phoneName: piece.phoneName } : {}), value: formatBillions(piece.amount), source: piece.source,
      tear: pieces.length === 1 ? "both" : index === 0 ? "left" : index === pieces.length - 1 ? "right" : "none",
      enter: index === 0 ? "unroll" : "drop",
      ...(label ? { label, inline: true } : {}),
      ...(index > 0 ? { delay: 250 + index * 250, afterTape: true } : {}),
    };
    return index === 0 ? [strip] : [strip, { kind: "tape", id: `tape-${piece.id}`, row: 0, at: from, delay: 350 + index * 250 }];
  });
  const desk = { unit: "billions" as const, ...scale, rows: 2, gap: 62, gapPhone: 34, topSpace: 26 };
  const above: Scene = { ...desk, items: held };
  const both: Scene = {
    ...desk,
    items: [
      ...held,
      { kind: "strip", id: "borrowed", row: 1, from: 0, amount: borrowed, ev: "calculated", name: "Borrowings", phoneName: "Borrowed", value: formatBillions(borrowed), source: borrowedSource, enter: "unroll" },
    ],
  };

  const gap = (amount: number): Rich => {
    const difference = amount - borrowed;
    if (difference === 0) return say`exactly what it borrowed`;
    return say`${figure(formatBillions(Math.abs(difference)), "calculated")} ${difference > 0 ? "more" : "less"} than it borrowed`;
  };
  const without = total - longTotal;
  const lines = s.simpleBorrowings.inputs.length;
  const holds = securities.length ? "Cash and securities" : "Cash";
  const steps: Step[] = [
    {
      id: "start",
      say: [
        securities.length
          ? say`On ${date}, ${name} held ${billions(cash, "reported", cashSource)} in cash, plus ${billions(total - cash, securities.length === 1 ? "reported" : "calculated", securitiesSource)} in securities it could turn into cash. Taped together: ${billions(total, "calculated", heldSource)}.`
          : say`On ${date}, ${name} held ${billions(cash, "reported", cashSource)} in cash. ${
              p.cashAndSecuritiesStatus === "no-reviewed-securities"
                ? "Its balance sheet has no marketable securities line, so only cash is on the desk."
                : "A securities line couldn’t be classified, so only cash is on the desk. FinPath won’t guess the rest."
            }`,
      ],
      button: "Unroll what it borrowed",
      icon: "roll",
      scene: above,
    },
    {
      id: "borrowed",
      say: [say`It had also borrowed ${billions(borrowed, "calculated", borrowedSource)}. The strip is blue because FinPath added up ${inWords(lines)} debt lines.`],
      button: longer.length ? "Decide what counts" : "Compare the two",
      scene: both,
    },
    longer.length
      ? {
          id: "count",
          say: [
            say`${longTotal > total / 2 ? "Most of the top strip is" : "Part of the top strip is"} securities that ${basis ? "don’t mature for more than a year" : `${name} classifies as non-current`}. Do you count them as cash?`,
          ],
          toggle: {
            label: basis ? "Count securities due in more than a year" : "Count the non-current securities",
            on: say`Counted: ${gap(total)}.`,
            off: say`Not counted: ${gap(without)}.`,
          },
          live: { kind: "count", ids: longer.flatMap((item) => [item.id, `tape-${item.id}`]) },
          button: "Check yourself",
          scene: both,
        }
      : {
          id: "count",
          say: [
            say`${holds} came to ${gap(total)}.${
              p.cashAndSecuritiesStatus === "calculated" ? ` ${name}’s balance sheet has no securities classified as non-current, so there is nothing to leave out.` : ""
            }`,
          ],
          button: "Check yourself",
          scene: both,
        },
    {
      id: "check",
      say: [],
      check: {
        question: longer.length
          ? basis
            ? say`Leave out the securities due in more than a year. Which is bigger?`
            : say`Leave out the non-current securities. Which is bigger?`
          : say`On that day, which was bigger?`,
        choices: [longer.length ? "Cash and the rest" : holds, "Borrowings"],
        answer: without >= borrowed ? 0 : 1,
        yes: `Yes. ${formatBillions(without)} against ${formatBillions(borrowed)}.${longer.length && total >= borrowed !== without >= borrowed ? " What you count changes the answer." : ""}`,
        no: longer.length ? `Leave out the last piece of the top strip. What stays is ${formatBillions(without)}.` : "Look at which strip is longer.",
      },
      button: "Finish",
      scene: both,
    },
    { id: "say", say: [], line: cashBorrowLine(entry, { held: heldSource, borrowed: borrowedSource }), scene: both },
  ];
  const all = securities.map((item) => item.amount);
  const near = securities.filter((item) => item.horizon !== "non-current").map((item) => item.amount);
  return withRounding({ company: entry.company, question, sources: book.sources, steps }, [
    { terms: [cash, ...all], total },
    { terms: [cash, total - cash], total },
    { terms: all, total: total - cash },
    { terms: [cash, ...near], total: without },
    { terms: [total, -borrowed], total: total - borrowed, gap: true },
    { terms: [cash, ...all, -borrowed], total: total - borrowed, gap: true },
    { terms: [cash, ...near, -borrowed], total: without - borrowed, gap: true },
  ]);
}

/* ---------------- Lesson 11 ---------------- */

export function threeStatementsPlan(data: ThreeStatementConnectionData, position: AvailablePosition | null, question: string): LessonPlan | null {
  const { filing, values: v, evidence } = data;
  const netIncome = evidence.incomeNetIncome.reportedFact.value;
  const cash = evidence.balanceCash.reportedFact.value;
  // The lesson is that these are the same amounts; without that there is nothing to draw.
  if (netIncome !== evidence.cashFlowNetIncome.reportedFact.value || cash !== v.endingCash) return null;
  const name = shortName(data.company.name);
  const book = sourceBook();
  const from = (key: string, what: string) => book.add(key, reportedSource(data.company.name, what, filing));
  const year = `FY${filing.fiscalYear}`;
  const date = formatDate(filing.asOfDate);
  const src = {
    sales: from("sales", `Revenue, ${year}`),
    netIncome: from("netIncome", `Net income, ${year}, on both statements: ${formatExactUsd(netIncome)}`),
    operating: from("operating", `Cash from operating activities, ${year}`),
    cash: from("cash", `Cash on ${date}, on both statements: ${formatExactUsd(cash)}`),
  };
  const balance = position?.balanceSheet.statement;
  const scene = (sheets: 1 | 2 | 3): Scene => {
    const join1 = sheets >= 2;
    const join2 = sheets >= 3;
    const all: SceneItem[] = [
      {
        kind: "sheet", id: "income", index: 0, title: "Income statement", detail: "one year",
        lines: [
          { name: "Sales", value: formatBillions(v.revenue), source: src.sales },
          { name: "Net income", value: formatBillions(netIncome), source: src.netIncome, marked: join1, onPhone: true },
        ],
      },
      {
        kind: "sheet", id: "cash-flow", index: 1, title: "Cash flow statement", detail: "the same year",
        lines: [
          { name: "Net income", value: formatBillions(netIncome), source: src.netIncome, marked: join1, onPhone: true },
          { name: "Cash from operations", value: formatBillions(v.operatingCashFlow), source: src.operating },
          { name: "Cash at year end", value: formatBillions(cash), source: src.cash, marked: join2, onPhone: true },
        ],
      },
      {
        kind: "sheet", id: "balance", index: 2, title: "Balance sheet", detail: `one day, ${date}`,
        lines: [
          { name: "Cash", value: formatBillions(cash), source: src.cash, marked: join2, onPhone: true },
          ...(balance
            ? [
                { name: "Total assets", value: formatBillions(balance.assets.value), source: from("assets", `Total assets, ${date}`) },
                { name: "Total liabilities", value: formatBillions(balance.liabilities.value), source: from("liabilities", `Total liabilities, ${date}`) },
              ]
            : []),
        ],
      },
    ];
    return { unit: "billions", max: 100, step: 20, minor: 10, rows: 1, noRuler: true, items: all.slice(0, sheets) };
  };
  const steps: Step[] = [
    {
      id: "income",
      say: [say`Every annual report has three main sheets. The first covers a year and ends with net income: ${billions(netIncome, "reported", src.netIncome)}.`],
      button: "Put down the second sheet",
      scene: scene(1),
    },
    {
      id: "cash-flow",
      say: [say`The cash flow statement starts from the same ${billions(netIncome, "reported", src.netIncome)}. One sheet ends where the next begins.`],
      button: "Put down the third sheet",
      scene: scene(2),
    },
    {
      id: "balance",
      say: [say`It ends with the cash ${name} had at year end, ${billions(cash, "reported", src.cash)}. The balance sheet shows the same ${billions(cash, "reported", src.cash)}.`],
      button: "Check yourself",
      scene: scene(3),
    },
    {
      id: "check",
      say: [],
      check: {
        question: say`Which sheet shows a single day, not a year?`,
        choices: ["Income statement", "Cash flow statement", "Balance sheet"],
        answer: 2,
        yes: `Yes. It is a snapshot of ${date}.`,
        no: "Look under each title. Two of them say “year”.",
      },
      button: "Finish",
      scene: scene(3),
    },
    {
      id: "say",
      say: [],
      line: say`Net income links the first two statements. Cash at year end links the last two.`,
      button: "Print line 4 of your checkup",
      icon: "print",
      scene: scene(3),
    },
  ];
  return {
    company: { ticker: data.company.ticker, name: data.company.name, slug: data.company.ticker.toLowerCase() },
    question,
    sources: book.sources,
    steps,
  };
}
