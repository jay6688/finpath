// The end of a part: the strips leave and the learner's Apple checkup sheet
// arrives with this part's line being printed.
import type { CheckupData } from "@/lib/v3-data-c";
import { howItGetsPaidShort } from "../../components/v3/business-sentences.ts";
import type { Scene } from "../paper-scene.ts";
import { businessLine, marginLine, operatingLine, peLine, positionLine } from "./lines.ts";
import type { CheckupSheet, LessonPlan } from "./types.ts";
import { calculatedSource, reportedSource, say, shortName, sourceBook, yearSpan } from "./write.ts";

export type PartNumber = 1 | 2 | 3 | 4 | 5;

export const sheetScene: Scene = {
  unit: "billions",
  max: 100,
  step: 20,
  minor: 10,
  rows: 1,
  noRuler: true,
  items: [{ kind: "report", id: "report" }],
};

const closing: Record<PartNumber, { apple: string; other: string }> = {
  1: { apple: "That is line 1 of your checkup.", other: "Your checkup is about Apple, so line 1 uses Apple’s numbers." },
  2: { apple: "That is line 2 of your checkup.", other: "Your checkup is about Apple, so line 2 uses Apple’s numbers." },
  3: {
    apple: "This line closes Part 3: the cash that came in, next to the profit.",
    other: "Your checkup is about Apple, so this line uses Apple’s numbers. It closes Part 3: the cash that came in, next to the profit.",
  },
  4: {
    apple: "This line closes Part 4: what Apple held, against what it had borrowed.",
    other: "This line closes Part 4: what Apple held, against what it had borrowed.",
  },
  5: { apple: "That is line 5, at the price you chose.", other: "Your checkup is about Apple, so line 5 uses Apple’s earnings, at the price you chose." },
};

/** Adds the step that prints this part's line. */
export function closePart(plan: LessonPlan | null, part: PartNumber): LessonPlan | null {
  if (!plan) return null;
  const words = closing[part][plan.company.ticker === "AAPL" ? "apple" : "other"];
  return { ...plan, steps: [...plan.steps, { id: "print", say: [say`${words}`], scene: sheetScene, prints: part }] };
}

/** The five lines, always Apple's, from one filing. Null lines are never invented. */
export function checkupSheet(data: CheckupData): CheckupSheet {
  if (data.state !== "available") return { fiscalYear: null, eps: null, lines: [null, null, null, null, null], sources: {} };
  const { capstone, position, income, priorIncome } = data;
  const book = sourceBook("sheet-");
  const { filing } = capstone;
  const company = capstone.company.name;
  const year = yearSpan({ fiscalYear: filing.fiscalYear, startDate: income.statement.statement.startDate, endDate: income.statement.statement.endDate });
  const reported = (key: string, what: string) => book.add(key, reportedSource(company, what, filing));
  const calculated = (key: string, how: string) => book.add(key, calculatedSource(company, how, filing));
  const revenue = reported("revenue", `Revenue, ${year}`);
  const s = position.balanceSheet.statement;
  return {
    fiscalYear: filing.fiscalYear,
    eps: capstone.perShare.dilutedEps.value,
    sources: book.sources,
    lines: [
      businessLine(
        {
          opener: howItGetsPaidShort(capstone.business.profile),
          revenue: capstone.performance.revenue.reportedFact.value,
          fiscalYear: filing.fiscalYear,
          growthPercent: capstone.performance.revenueGrowth?.calculation.displayedResult ?? null,
        },
        { revenue, growth: calculated("growth", "Change in revenue from the year before ÷ the year before") },
      ),
      marginLine(
        {
          name: income.company.name,
          fiscalYear: income.statement.statement.fiscalYear,
          percent: income.derivation.displayPercent,
          priorPercent: priorIncome ? priorIncome.derivation.displayPercent : null,
        },
        {
          now: calculated("margin", `Net income ÷ revenue × $100, ${year}`),
          prior: priorIncome
            ? book.add("prior", calculatedSource(company, `Net income ÷ revenue × $100, ${yearSpan(priorIncome.statement.statement)}`, priorIncome.statement.statement))
            : undefined,
        },
      ),
      operatingLine(
        {
          name: company,
          fiscalYear: filing.fiscalYear,
          operatingCashFlow: capstone.cash.operatingCashFlow.reportedFact.value,
          netIncome: capstone.performance.netIncome.reportedFact.value,
        },
        { cash: reported("operating", `Operating cash flow, ${year}`), netIncome: reported("netIncome", `Net income, ${year}`) },
      ),
      positionLine(position, {
        held: calculated("held", ["Cash", ...position.cashDebt.securityPositions.map((item) => item.label)].join(" + ")),
        borrowed: calculated("borrowed", s.simpleBorrowings.formula),
        longer: reported("longer", position.cashDebt.securityPositions.filter((item) => item.horizon === "non-current").map((item) => item.label).join(" + ") || "Non-current securities"),
      }),
      peLine({ name: shortName(company), fiscalYear: filing.fiscalYear }),
    ],
  };
}
