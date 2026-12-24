// From what the loaders return to a lesson's plan, one function per lesson.
// Used by the lesson pages, and by the small desks on lists and links.
import { howItGetsPaidShort } from "@/components/v3/business-sentences";
import { getBusinessModelProfile } from "@/content/business-models";
import { cashChainFromCapstone, type CashChain } from "@/lib/cash-chain";
import type { CashActivityPresentation, FreeCashFlowPresentation } from "@/lib/cash-flow-learning";
import { cashFlowProfile } from "@/lib/cash-flow-profiles";
import { getLesson, lessonQuestionFor, type ConceptId } from "@/lib/lesson-catalog";
import type { OperatingCashFlowPresentation } from "@/lib/operating-cash-flow";
import {
  loadBusinessModel, loadIncomeLesson, loadRevenueLesson, type BusinessModelData, type IncomeLessonData, type RevenueLessonData,
} from "@/lib/v3-data";
import {
  loadActivityLesson, loadFreeCashLesson, loadOperatingCashLesson, loadPositionLesson, loadThreeStatementsLesson,
  type CashLessonData, type PositionLessonData, type ThreeStatementsLessonData,
} from "@/lib/v3-data-b";
import { loadCheckup, loadPerShareLesson, type PerShareLessonData } from "@/lib/v3-data-c";
import type { Scene } from "@/lib/paper-scene";

import { checkupSheet, closePart, sheetScene } from "./close";
import { businessModelPlan, growthPlan, revenuePlan } from "./part1";
import { marginPlan, profitPlan } from "./part2";
import { activityPlan, freeCashPlan, operatingCashPlan } from "./part3";
import { balancePlan, cashDebtPlan, threeStatementsPlan } from "./part4";
import { epsPlan, marketCapPlan, pePlan } from "./part5";
import type { CheckupSheet, LessonPlan } from "./types";
import { possessive, shortName } from "./write";

const questionOf = (id: ConceptId, company?: string) => {
  const lesson = getLesson(id);
  return company ? lessonQuestionFor(lesson, shortName(company)) : lesson.question;
};

/** Another company's sentence is practice: the checkup is Apple's. */
function labelled(plan: LessonPlan | null): LessonPlan | null {
  if (!plan || plan.company.ticker === "AAPL") return plan;
  const note = `This is ${possessive(shortName(plan.company.name))} version. Your checkup uses Apple.`;
  return { ...plan, steps: plan.steps.map((step) => (step.id === "say" && !step.note ? { ...step, note } : step)) };
}

const appleChain = (data: CashLessonData<unknown>): CashChain | null =>
  data.appleChain.state === "available" ? cashChainFromCapstone(data.appleChain.data) : null;

const equipmentWords = (ticker: string) => cashFlowProfile(ticker)?.equipment.full ?? "property and equipment";

export const plans = {
  businessModel: (data: BusinessModelData) => labelled(businessModelPlan(data, questionOf("business-model", data.selected.profile.company.name))),

  /** Every company's plan at once: lesson 2 switches without a new request. */
  revenue: (data: RevenueLessonData): Record<string, LessonPlan | null> =>
    Object.fromEntries(data.companies.map(({ ticker }) => [ticker, labelled(revenuePlan(data.all, ticker, questionOf("revenue")))])),

  growth(data: RevenueLessonData) {
    const entry = data.all.find((item) => item.company.ticker === data.selected?.ticker);
    if (entry?.state !== "available") return null;
    let opener: string;
    try {
      opener = howItGetsPaidShort(getBusinessModelProfile(entry.company.ticker));
    } catch {
      return null;
    }
    return closePart(labelled(growthPlan(entry, opener, questionOf("revenue-growth"))), 1);
  },

  profit: (data: IncomeLessonData) => (data.apple?.state === "available" ? profitPlan(data.apple, questionOf("profit")) : null),

  margin: (data: IncomeLessonData) => closePart(marginPlan(data, questionOf("net-profit-margin")), 2),

  operatingCash(data: CashLessonData<OperatingCashFlowPresentation>) {
    if (!data.selected || data.chain.state !== "available" || data.lesson.state !== "available") return null;
    return operatingCashPlan({ company: data.selected, chain: data.chain.data, apple: appleChain(data), presentation: data.lesson.presentation, question: questionOf("operating-cash-flow") });
  },

  activity(data: CashLessonData<CashActivityPresentation>) {
    if (!data.selected || data.chain.state !== "available" || data.lesson.state !== "available") return null;
    return activityPlan({
      company: data.selected, chain: data.chain.data, apple: appleChain(data), presentation: data.lesson.presentation,
      equipment: equipmentWords(data.selected.ticker), question: questionOf("investing-financing-cash-flow"),
    });
  },

  freeCash(data: CashLessonData<FreeCashFlowPresentation>) {
    if (!data.selected || data.chain.state !== "available") return null;
    return closePart(
      labelled(freeCashPlan({ company: data.selected, chain: data.chain.data, equipment: equipmentWords(data.selected.ticker), question: questionOf("free-cash-flow") })),
      3,
    );
  },

  balance(data: PositionLessonData) {
    const entry = data.entries.find((item) => item.company.ticker === data.selected?.ticker);
    return entry?.state === "available" ? labelled(balancePlan(entry, data.entries, questionOf("balance-sheet"))) : null;
  },

  cashDebt(data: PositionLessonData) {
    const entry = data.entries.find((item) => item.company.ticker === data.selected?.ticker);
    return entry?.state === "available" ? labelled(cashDebtPlan(entry, questionOf("cash-and-debt"))) : null;
  },

  threeStatements(data: ThreeStatementsLessonData) {
    if (data.connection.state !== "available") return null;
    const position = data.applePosition?.state === "available" ? data.applePosition : null;
    return closePart(threeStatementsPlan(data.connection.data, position, questionOf("three-statements-connect")), 4);
  },

  eps: (data: PerShareLessonData) =>
    data.selected && data.eps?.state === "available" ? labelled(epsPlan(data.selected, data.eps.response, questionOf("eps-and-share-count"))) : null,

  marketCap: (data: PerShareLessonData) =>
    data.selected && data.shares?.state === "available" ? labelled(marketCapPlan(data.selected, data.shares.response, questionOf("market-cap", data.selected.name))) : null,

  pe: (data: PerShareLessonData) =>
    data.selected && data.eps?.state === "available" ? closePart(labelled(pePlan(data.selected, data.eps.response, questionOf("pe-ratio", data.selected.name))), 5) : null,
};

type Query = string | undefined;
const planFor: Record<Exclude<ConceptId, "capstone">, (query: Query) => Promise<LessonPlan | null>> = {
  "business-model": async (query) => plans.businessModel(await loadBusinessModel(query)),
  revenue: async (query) => {
    const data = await loadRevenueLesson(query);
    return data.selected ? (plans.revenue(data)[data.selected.ticker] ?? null) : null;
  },
  "revenue-growth": async (query) => plans.growth(await loadRevenueLesson(query)),
  profit: async () => plans.profit(await loadIncomeLesson()),
  "net-profit-margin": async () => plans.margin(await loadIncomeLesson()),
  "operating-cash-flow": async (query) => plans.operatingCash(await loadOperatingCashLesson(query)),
  "investing-financing-cash-flow": async (query) => plans.activity(await loadActivityLesson(query)),
  "free-cash-flow": async (query) => plans.freeCash(await loadFreeCashLesson(query)),
  "balance-sheet": async (query) => plans.balance(await loadPositionLesson(query, "balanceSheet")),
  "cash-and-debt": async (query) => plans.cashDebt(await loadPositionLesson(query, "cashDebt")),
  "three-statements-connect": async () => plans.threeStatements(await loadThreeStatementsLesson()),
  "eps-and-share-count": async (query) => plans.eps(await loadPerShareLesson(query, "eps")),
  "market-cap": async (query) => plans.marketCap(await loadPerShareLesson(query, "market-cap")),
  "pe-ratio": async (query) => plans.pe(await loadPerShareLesson(query, "pe")),
};

/**
 * The picture on a lesson's small desk: how its paper ends up. Lesson 5 shows the
 * strip before the cut, so a list never gives its answer away. Null when the
 * records can't be loaded: an empty mat, never a made-up drawing.
 */
export async function loadSmallScene(id: ConceptId, query?: string): Promise<Scene | null> {
  if (id === "capstone") return sheetScene;
  try {
    const plan = await planFor[id](query);
    if (!plan) return null;
    if (id === "net-profit-margin") return plan.steps[0].scene;
    return plan.steps.filter((step) => !step.prints).at(-1)?.scene ?? null;
  } catch {
    return null;
  }
}

/** The five printed lines. Started without waiting; an error leaves them empty, never invented. */
export function loadSheet(): Promise<CheckupSheet> {
  return loadCheckup()
    .then(checkupSheet)
    .catch(() => checkupSheet({ state: "unavailable", message: "" }));
}
