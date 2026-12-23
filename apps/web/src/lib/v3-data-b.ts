// Server-side data for Redesign V3 lessons 6-11. Each loader reuses the V2
// lesson's own content binding and validators, then adds what the V3 skeleton
// needs. Missing or mismatched evidence comes back as unavailable, never as 0.
import ifContent from "@/content/cash-flow-lessons/aapl-investing-financing-fy2026.json";
import fcfContent from "@/content/cash-flow-lessons/aapl-free-cash-flow-fy2026.json";
import ocfContent from "@/content/cash-flow-lessons/aapl-operating-cash-flow-fy2026.json";
import {
  FinPathApiError,
  getCompanyBalanceSheet,
  getCompanyCashFlowStatement,
  type CompanyBalanceSheet,
  type CompanyCashFlowStatement,
  type SupportedCompany,
} from "@/lib/api";
import {
  buildBalanceSheetPresentation,
  buildCashDebtPresentation,
  validateBalanceSheetForLesson,
  type BalanceSheetPresentation,
  type CashDebtPresentation,
} from "@/lib/balance-sheet-learning";
import { getCapstoneData, type CapstoneData } from "@/lib/capstone-data";
import {
  buildCashActivityPresentation,
  buildFreeCashFlowPresentation,
  type CashActivityPresentation,
  type FreeCashFlowPresentation,
} from "@/lib/cash-flow-learning";
import { resolveCompanyQuery } from "@/lib/company-selection";
import {
  buildOperatingCashFlowPresentation,
  validateCashFlowStatementForLesson,
  type OperatingCashFlowPresentation,
} from "@/lib/operating-cash-flow";
import { getThreeStatementConnectionData } from "@/lib/three-statements-data";
import type { ThreeStatementConnectionData } from "@/lib/three-statements";
import { loadRegistry, type CompanyIdentity, type Unavailable } from "@/lib/v3-data";

function describe(error: unknown, fallback: string): string {
  return error instanceof FinPathApiError ? error.message : error instanceof Error ? error.message : fallback;
}

const identity = (company: SupportedCompany): CompanyIdentity => ({
  ticker: company.ticker,
  name: company.name,
  slug: company.slug,
});

/** Apple's full reviewed chain for its newest reviewed year (net income, cash flow, position). */
async function loadAppleChain(): Promise<{ state: "available"; data: CapstoneData } | Unavailable> {
  try {
    return { state: "available", data: await getCapstoneData() };
  } catch (error) {
    return { state: "unavailable", message: describe(error, "Apple’s reviewed records could not be loaded together.") };
  }
}

/* ---------------- Lessons 6-8 · Cash flow (Apple) ---------------- */

export type CashLessonData<P> = {
  chain: Awaited<ReturnType<typeof loadAppleChain>>;
  /** The V2 lesson's own statement and presentation for Work it through. */
  lesson: { state: "available"; statement: CompanyCashFlowStatement; presentation: P } | Unavailable;
};

async function loadAppleCashFlow(fiscalYear: number): Promise<CompanyCashFlowStatement> {
  return getCompanyCashFlowStatement("AAPL", fiscalYear);
}

export async function loadOperatingCashLesson(): Promise<CashLessonData<OperatingCashFlowPresentation>> {
  const [chain, lesson] = await Promise.all([
    loadAppleChain(),
    (async (): Promise<CashLessonData<OperatingCashFlowPresentation>["lesson"]> => {
      try {
        const statement = await loadAppleCashFlow(ocfContent.fiscalYear);
        validateCashFlowStatementForLesson(statement.statement, {
          fiscalYear: ocfContent.fiscalYear,
          accession: ocfContent.accession,
        });
        return { state: "available", statement, presentation: buildOperatingCashFlowPresentation(statement.statement) };
      } catch (error) {
        return { state: "unavailable", message: describe(error, "Operating cash flow is unavailable right now.") };
      }
    })(),
  ]);
  return { chain, lesson };
}

export async function loadActivityLesson(): Promise<CashLessonData<CashActivityPresentation>> {
  const [chain, lesson] = await Promise.all([
    loadAppleChain(),
    (async (): Promise<CashLessonData<CashActivityPresentation>["lesson"]> => {
      try {
        const statement = await loadAppleCashFlow(ifContent.fiscalYear);
        const presentation = buildCashActivityPresentation(statement.statement, {
          fiscalYear: ifContent.fiscalYear,
          accession: ifContent.accession,
        });
        return { state: "available", statement, presentation };
      } catch (error) {
        return { state: "unavailable", message: describe(error, "The cash flow statement is unavailable right now.") };
      }
    })(),
  ]);
  return { chain, lesson };
}

export async function loadFreeCashLesson(): Promise<CashLessonData<FreeCashFlowPresentation>> {
  const [chain, lesson] = await Promise.all([
    loadAppleChain(),
    (async (): Promise<CashLessonData<FreeCashFlowPresentation>["lesson"]> => {
      try {
        const statement = await loadAppleCashFlow(fcfContent.fiscalYear);
        const presentation = buildFreeCashFlowPresentation(statement.statement, {
          fiscalYear: fcfContent.fiscalYear,
          accession: fcfContent.accession,
        });
        return { state: "available", statement, presentation };
      } catch (error) {
        return { state: "unavailable", message: describe(error, "Free cash flow inputs are unavailable right now.") };
      }
    })(),
  ]);
  return { chain, lesson };
}

/* ---------------- Lessons 9-10 · Financial position (three companies) ---------------- */

export type PositionEntry =
  | {
      state: "available";
      company: CompanyIdentity;
      balanceSheet: CompanyBalanceSheet;
      position: BalanceSheetPresentation;
      cashDebt: CashDebtPresentation;
    }
  | (Unavailable & { company: CompanyIdentity });

export type PositionLessonData = {
  companies: CompanyIdentity[];
  selected: CompanyIdentity | null;
  entries: PositionEntry[];
  /** Apple's full chain, for the checkup line (which is about Apple). */
  chain: Awaited<ReturnType<typeof loadAppleChain>>;
  error: string | null;
};

export async function loadPosition(company: SupportedCompany): Promise<PositionEntry> {
  if (!company.capabilities.balanceSheet) {
    return { state: "unavailable", company: identity(company), message: "No reviewed balance sheet yet" };
  }
  try {
    const balanceSheet = await getCompanyBalanceSheet(company.ticker, company.reviewedFiscalYear);
    validateBalanceSheetForLesson(balanceSheet.statement, balanceSheet.company);
    return {
      state: "available",
      company: identity(company),
      balanceSheet,
      position: buildBalanceSheetPresentation(balanceSheet),
      cashDebt: buildCashDebtPresentation(balanceSheet),
    };
  } catch (error) {
    return { state: "unavailable", company: identity(company), message: describe(error, "The balance sheet is unavailable right now.") };
  }
}

/**
 * Lessons 9 and 10 each check their own registry capability; a company
 * reviewed for the Balance Sheet is never assumed reviewed for Cash & Debt.
 */
export async function loadPositionLesson(
  query: string | string[] | undefined,
  capability: "balanceSheet" | "cashDebt",
): Promise<PositionLessonData> {
  const registry = (await loadRegistry()).filter(
    (company) => company.capabilities.balanceSheet && company.capabilities[capability],
  );
  if (registry.length === 0) {
    return { companies: [], selected: null, entries: [], chain: { state: "unavailable", message: "" }, error: "The company list is unavailable right now." };
  }
  const selected = resolveCompanyQuery(query, registry);
  const [entries, chain] = await Promise.all([Promise.all(registry.map(loadPosition)), loadAppleChain()]);
  return { companies: registry.map(identity), selected: identity(selected), entries, chain, error: null };
}

/* ---------------- Lesson 11 · Three statements (Apple) ---------------- */

export type ThreeStatementsLessonData = {
  connection: { state: "available"; data: ThreeStatementConnectionData } | Unavailable;
  chain: Awaited<ReturnType<typeof loadAppleChain>>;
  /** Apple's balance sheet presentations, for the complete Part 4 line. */
  applePosition: PositionEntry | null;
};

export async function loadThreeStatementsLesson(): Promise<ThreeStatementsLessonData> {
  const registry = await loadRegistry();
  const apple = registry.find((company) => company.ticker === "AAPL" && company.capabilities.threeStatements);
  const [connection, chain, applePosition] = await Promise.all([
    (async (): Promise<ThreeStatementsLessonData["connection"]> => {
      if (!apple) return { state: "unavailable", message: "Apple does not currently have all three reviewed statements." };
      try {
        return { state: "available", data: await getThreeStatementConnectionData(apple) };
      } catch (error) {
        return { state: "unavailable", message: describe(error, "The three statements are unavailable right now.") };
      }
    })(),
    loadAppleChain(),
    apple ? loadPosition(apple) : Promise.resolve(null),
  ]);
  return { connection, chain, applePosition };
}
