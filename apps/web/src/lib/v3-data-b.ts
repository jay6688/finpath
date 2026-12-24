// Server-side data for Redesign V3 lessons 6-11. Each loader reuses the V2
// lesson's own content binding and validators, then adds what the V3 skeleton
// needs. Missing or mismatched evidence comes back as unavailable, never as 0.
import { cashLessonContent, type CashLessonContent } from "@/content/cash-flow-lessons";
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
import { buildCashChain, cashChainFromCapstone, type CashChain } from "@/lib/cash-chain";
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
import { loadIncome, loadRegistry, type CompanyIdentity, type Unavailable } from "@/lib/v3-data";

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

/* ---------------- Lessons 6-8 · Cash flow (companies reviewed for it) ---------------- */

export type CashChainResult = { state: "available"; data: CashChain } | Unavailable;

export type CashLessonData<P> = {
  /** Companies with a reviewed cash flow statement; the others are only named. */
  companies: CompanyIdentity[];
  notReviewed: CompanyIdentity[];
  selected: CompanyIdentity | null;
  chain: CashChainResult;
  /** Apple's full chain, for the checkup line (which is always about Apple). */
  appleChain: Awaited<ReturnType<typeof loadAppleChain>>;
  /** The V2 lesson's own statement and presentation for Work it through. */
  lesson: { state: "available"; statement: CompanyCashFlowStatement; presentation: P } | Unavailable;
};

type AppleChain = Awaited<ReturnType<typeof loadAppleChain>>;

/**
 * One company's net income, cash flow totals and free cash flow. Apple's come
 * from the checkup package; any other company needs its own reviewed content
 * and both statements from one filing.
 */
export async function loadCashChain(company: SupportedCompany, appleChain?: AppleChain): Promise<CashChainResult> {
  if (!company.capabilities.cashFlow) {
    return { state: "unavailable", message: `FinPath hasn’t checked ${company.name}’s cash flow statement yet.` };
  }
  if (company.ticker === "AAPL") {
    const chain = appleChain ?? (await loadAppleChain());
    return chain.state === "available" ? { state: "available", data: cashChainFromCapstone(chain.data) } : chain;
  }
  try {
    const { fiscalYear, accession } = cashLessonContent(company.ticker).operating;
    const [income, cashFlow] = await Promise.all([
      loadIncome(company, fiscalYear),
      getCompanyCashFlowStatement(company.ticker, fiscalYear),
    ]);
    if (income.state !== "available") return { state: "unavailable", message: income.message };
    const data = buildCashChain(income.statement, cashFlow, {
      ticker: company.ticker,
      cik: company.cik,
      fiscalYear,
      accession,
    });
    return { state: "available", data };
  } catch (error) {
    return { state: "unavailable", message: describe(error, "The cash flow statement is unavailable right now.") };
  }
}

async function loadCashLesson<P>(
  query: string | string[] | undefined,
  part: keyof CashLessonContent,
  fallback: string,
  present: (
    statement: CompanyCashFlowStatement["statement"],
    expected: { fiscalYear: number; accession: string; ticker: string },
  ) => P,
): Promise<CashLessonData<P>> {
  const registry = await loadRegistry();
  const reviewed = registry.filter((company) => company.capabilities.cashFlow);
  const notReviewed = registry.filter((company) => !company.capabilities.cashFlow).map(identity);
  if (reviewed.length === 0) {
    const none: Unavailable = { state: "unavailable", message: "The company list is unavailable right now." };
    return { companies: [], notReviewed, selected: null, chain: none, appleChain: none, lesson: none };
  }
  const company = resolveCompanyQuery(query, reviewed);
  const appleChainLoading = loadAppleChain();
  const [appleChain, chain, lesson] = await Promise.all([
    appleChainLoading,
    company.ticker === "AAPL"
      ? appleChainLoading.then((loaded) => loadCashChain(company, loaded))
      : loadCashChain(company),
    (async (): Promise<CashLessonData<P>["lesson"]> => {
      try {
        const content = cashLessonContent(company.ticker)[part];
        const statement = await getCompanyCashFlowStatement(company.ticker, content.fiscalYear);
        if (statement.company.ticker !== company.ticker || statement.company.cik !== company.cik) {
          throw new FinPathApiError("The cash flow statement does not match the selected company.");
        }
        const presentation = present(statement.statement, {
          fiscalYear: content.fiscalYear,
          accession: content.accession,
          ticker: company.ticker,
        });
        return { state: "available", statement, presentation };
      } catch (error) {
        return { state: "unavailable", message: describe(error, fallback) };
      }
    })(),
  ]);
  return { companies: reviewed.map(identity), notReviewed, selected: identity(company), chain, appleChain, lesson };
}

type CompanyQuery = string | string[] | undefined;

export function loadOperatingCashLesson(query?: CompanyQuery): Promise<CashLessonData<OperatingCashFlowPresentation>> {
  return loadCashLesson(query, "operating", "Operating cash flow is unavailable right now.", (statement, expected) => {
    validateCashFlowStatementForLesson(statement, expected);
    return buildOperatingCashFlowPresentation(statement, expected.ticker);
  });
}

export function loadActivityLesson(query?: CompanyQuery): Promise<CashLessonData<CashActivityPresentation>> {
  return loadCashLesson(query, "activity", "The cash flow statement is unavailable right now.", buildCashActivityPresentation);
}

export function loadFreeCashLesson(query?: CompanyQuery): Promise<CashLessonData<FreeCashFlowPresentation>> {
  return loadCashLesson(query, "free", "Free cash flow inputs are unavailable right now.", buildFreeCashFlowPresentation);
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
