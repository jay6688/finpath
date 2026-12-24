// Server-side data for Redesign V3 lessons 12-15. Each loader reuses the V2
// lesson's own validators; missing or mismatched evidence comes back as
// unavailable, never as 0. No market prices are loaded anywhere: the only
// price on these pages is the one the learner types.
import {
  FinPathApiError,
  getCompanyEarningsPerShare,
  getCompanySharesOutstanding,
  type CompanyEarningsPerShare,
  type CompanySharesOutstanding,
  type SupportedCompany,
} from "@/lib/api";
import { CapstoneDataError, getCapstoneData, type CapstoneData } from "@/lib/capstone-data";
import { resolveCompanyQuery } from "@/lib/company-selection";
import { EarningsPerShareDataError, validateEarningsPerShareForLesson } from "@/lib/earnings-per-share";
import { MarketCapLearningError, validateSharesOutstandingForLesson } from "@/lib/market-cap-learning";
import { PeRatioLearningError, validatePeRatioResponse } from "@/lib/pe-ratio-learning";
import { loadIncomeLesson, loadRegistry, type CompanyIdentity, type ReconciledIncome, type Unavailable } from "@/lib/v3-data";
import { loadPosition, type PositionEntry } from "@/lib/v3-data-b";

function describe(error: unknown, fallback: string): string {
  return error instanceof FinPathApiError ||
    error instanceof EarningsPerShareDataError ||
    error instanceof MarketCapLearningError ||
    error instanceof PeRatioLearningError ||
    error instanceof CapstoneDataError
    ? error.message
    : fallback;
}

const identity = (company: SupportedCompany): CompanyIdentity => ({
  ticker: company.ticker,
  name: company.name,
  slug: company.slug,
});

type Loaded<T> = { state: "available"; response: T } | Unavailable;

export type PerShareLessonData = {
  companies: CompanyIdentity[];
  selected: CompanyIdentity | null;
  eps: Loaded<CompanyEarningsPerShare> | null;
  shares: Loaded<CompanySharesOutstanding> | null;
  error: string | null;
};

async function loadEps(company: SupportedCompany, forPe: boolean): Promise<Loaded<CompanyEarningsPerShare>> {
  try {
    const payload = await getCompanyEarningsPerShare(company.ticker, company.reviewedFiscalYear);
    return {
      state: "available",
      response: forPe ? validatePeRatioResponse(payload, company) : validateEarningsPerShareForLesson(payload, company),
    };
  } catch (error) {
    return { state: "unavailable", message: describe(error, "Reviewed EPS is unavailable right now.") };
  }
}

async function loadShares(company: SupportedCompany): Promise<Loaded<CompanySharesOutstanding>> {
  try {
    const payload = await getCompanySharesOutstanding(company.ticker, company.reviewedFiscalYear);
    return { state: "available", response: validateSharesOutstandingForLesson(payload, company) };
  } catch (error) {
    return { state: "unavailable", message: describe(error, "Reviewed shares outstanding are unavailable right now.") };
  }
}

/**
 * Lessons 12-14. Each lesson filters by the capability it needs; a company
 * reviewed for EPS is never assumed reviewed for shares outstanding.
 */
export async function loadPerShareLesson(
  query: string | string[] | undefined,
  lesson: "eps" | "market-cap" | "pe",
): Promise<PerShareLessonData> {
  const needsEps = lesson !== "market-cap";
  const needsShares = lesson !== "pe";
  const registry = (await loadRegistry()).filter(
    (company) =>
      (!needsEps || company.capabilities.earningsPerShare) && (!needsShares || company.capabilities.sharesOutstanding),
  );
  if (registry.length === 0) {
    return { companies: [], selected: null, eps: null, shares: null, error: "The company list is unavailable right now." };
  }
  const selected = resolveCompanyQuery(query, registry);
  const [eps, shares] = await Promise.all([
    needsEps ? loadEps(selected, lesson === "pe") : Promise.resolve(null),
    needsShares ? loadShares(selected) : Promise.resolve(null),
  ]);
  return { companies: registry.map(identity), selected: identity(selected), eps, shares, error: null };
}

/* ---------------- Lesson 15 · Checkup ---------------- */

export type CheckupData =
  | {
      state: "available";
      capstone: CapstoneData;
      /** Apple's balance-sheet presentations from the same filing (line 4). */
      position: Extract<PositionEntry, { state: "available" }>;
      /** Apple's newest reviewed year and, when reviewed, the year before (line 2). */
      income: ReconciledIncome;
      priorIncome: ReconciledIncome | null;
    }
  | Unavailable;

/**
 * The five checkup lines come from three loaders, so they are checked to be
 * the same company and the same filing before any line is written.
 */
export async function loadCheckup(): Promise<CheckupData> {
  try {
    const registry = await loadRegistry();
    const apple = registry.find((company) => company.ticker === "AAPL");
    if (!apple) throw new CapstoneDataError("Apple is not in the reviewed company list right now.");
    const [capstone, position, incomeLesson] = await Promise.all([getCapstoneData(), loadPosition(apple), loadIncomeLesson()]);
    if (position.state !== "available") throw new CapstoneDataError(position.message);
    if (incomeLesson.apple?.state !== "available") throw new CapstoneDataError("Apple’s income statement is unavailable right now.");
    const sameFiling =
      position.balanceSheet.statement.accession === capstone.filing.accession &&
      position.balanceSheet.statement.asOfDate === capstone.filing.asOfDate &&
      incomeLesson.apple.statement.statement.accession === capstone.filing.accession;
    if (!sameFiling) throw new CapstoneDataError("Apple’s records do not all come from the same reviewed filing.");
    return {
      state: "available",
      capstone,
      position,
      income: incomeLesson.apple,
      priorIncome: incomeLesson.applePriorYear?.state === "available" ? incomeLesson.applePriorYear : null,
    };
  } catch (error) {
    return { state: "unavailable", message: describe(error, "Apple’s reviewed records could not be loaded together.") };
  }
}
