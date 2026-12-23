// Server-side data for Redesign V3 pages. Every number goes through the
// existing API client, validators and derivations; anything that cannot be
// validated comes back as an explicit unavailable state, never a fallback.
import {
  buildRevenueOriginTrace,
  businessModelProfiles,
  getBusinessModelProfile,
  type BusinessModelProfile,
  type RevenueOriginTrace,
} from "@/content/business-models";
import profitContent from "@/content/profit-lessons/aapl-profit-fy2025.json";
import {
  FinPathApiError,
  getCompanyIncomeStatement,
  getCompanyOverview,
  getSupportedCompanies,
  type AnnualFinancialFact,
  type CompanyIncomeStatement,
  type DataState,
  type IncomeStatementLineId,
  type SupportedCompany,
} from "@/lib/api";
import { getCompanyRevenueData, type CompanyRevenueData } from "@/lib/company-revenue-data";
import { resolveCompanyQuery } from "@/lib/company-selection";
import { buildNetProfitMarginEvidence, type DerivedEvidence } from "@/lib/evidence";
import {
  buildRevenueGrowthRows,
  orderRevenueSeries,
  type RevenueGrowthRow,
} from "@/lib/history-insight";
import {
  buildProfitLedgerPresentation,
  validateProfitStatementForLesson,
} from "@/lib/profit-learning";
import { deriveNetProfitMargin, type NetProfitMarginDerivation } from "@/lib/profit-margin";

export type Unavailable = { state: "unavailable"; message: string };
export type CompanyIdentity = Pick<SupportedCompany, "ticker" | "name" | "slug">;

function describe(error: unknown, fallback: string): string {
  return error instanceof FinPathApiError ? error.message : error instanceof Error ? error.message : fallback;
}

export async function loadRegistry(): Promise<SupportedCompany[]> {
  try {
    return await getSupportedCompanies();
  } catch {
    return [];
  }
}

const identity = (company: SupportedCompany): CompanyIdentity => ({
  ticker: company.ticker,
  name: company.name,
  slug: company.slug,
});

/* ---------------- Revenue facts ---------------- */

export type LatestRevenue =
  | {
      state: "available";
      company: CompanyIdentity;
      latest: AnnualFinancialFact;
      series: AnnualFinancialFact[];
      growth: RevenueGrowthRow[];
      dataState: DataState;
      retrievedAt: string;
      /** A newer annual filing FinPath hasn't checked yet; its numbers aren't used. */
      newerFiling: { filedAt: string; accession: string } | null;
    }
  | (Unavailable & { company: CompanyIdentity });

export async function loadRevenue(company: SupportedCompany): Promise<LatestRevenue> {
  if (!company.capabilities.revenue) {
    return { state: "unavailable", company: identity(company), message: "No reviewed Revenue record yet" };
  }
  try {
    const overview = await getCompanyOverview(company.ticker);
    if (overview.company.ticker !== company.ticker || overview.company.cik !== company.cik) {
      throw new FinPathApiError("The Revenue record does not match the selected company.");
    }
    const series = orderRevenueSeries(overview.series);
    const latest = series.at(-1);
    if (!latest) throw new FinPathApiError("No reported annual Revenue is available.");
    return {
      state: "available",
      company: identity(company),
      latest,
      series,
      growth: buildRevenueGrowthRows(series),
      dataState: overview.dataStatus.state,
      retrievedAt: overview.dataStatus.retrievedAt,
      newerFiling: overview.newerAnnualFiling ?? null,
    };
  } catch (error) {
    return { state: "unavailable", company: identity(company), message: describe(error, "Revenue is unavailable right now.") };
  }
}

export async function loadRevenueForAll(registry: SupportedCompany[]): Promise<LatestRevenue[]> {
  return Promise.all(registry.map(loadRevenue));
}

/* ---------------- Home ---------------- */

export type HomeData = {
  companies: SupportedCompany[];
  apple: LatestRevenue | null;
  /** Apple's reviewed, reconciled income statement for the flow chart (V3.1). */
  appleIncome: IncomeResult | null;
};

export async function loadHome(): Promise<HomeData> {
  const companies = await loadRegistry();
  const apple = companies.find((company) => company.ticker === "AAPL");
  if (!apple) return { companies, apple: null, appleIncome: null };
  const [revenue, income] = await Promise.all([loadRevenue(apple), loadIncome(apple, apple.reviewedFiscalYear)]);
  return { companies, apple: revenue, appleIncome: income };
}

/* ---------------- Lesson 1 · Business Model ---------------- */

export type BusinessModelData = {
  companies: CompanyIdentity[];
  selected: { profile: BusinessModelProfile; trace: RevenueOriginTrace };
  all: Array<{ profile: BusinessModelProfile; trace: RevenueOriginTrace }>;
  /** Total reported Revenue for the profile's fiscal year: the end of every path. */
  revenue: { state: "available"; fact: AnnualFinancialFact } | Unavailable;
};

export async function loadBusinessModel(query: string | string[] | undefined): Promise<BusinessModelData> {
  const all = businessModelProfiles.map((profile) => ({ profile, trace: buildRevenueOriginTrace(profile) }));
  const companies = all.map(({ profile }) => profile.company);
  const chosen = resolveCompanyQuery(query, companies);
  const selectedProfile = getBusinessModelProfile(chosen.ticker);
  const selected = all.find(({ profile }) => profile.company.ticker === selectedProfile.company.ticker) ?? all[0];

  const registry = await loadRegistry();
  const registered = registry.find((company) => company.ticker === chosen.ticker);
  let revenue: BusinessModelData["revenue"];
  if (!registered) {
    revenue = { state: "unavailable", message: "The company list is unavailable right now." };
  } else {
    const loaded = await loadRevenue(registered);
    if (loaded.state === "unavailable") {
      revenue = { state: "unavailable", message: loaded.message };
    } else {
      const matches = loaded.series.filter((fact) => fact.fiscalYear === selected.profile.filing.fiscalYear);
      revenue =
        matches.length === 1
          ? { state: "available", fact: matches[0] }
          : { state: "unavailable", message: `No single reported Revenue fact for FY${selected.profile.filing.fiscalYear}.` };
    }
  }
  return { companies, selected, all, revenue };
}

/* ---------------- Income statements (lessons 4 and 5) ---------------- */

export type ReconciledIncome = {
  state: "available";
  company: CompanyIdentity;
  statement: CompanyIncomeStatement;
  lines: Record<IncomeStatementLineId, number>;
  derivation: NetProfitMarginDerivation;
  marginEvidence: DerivedEvidence;
};

export type IncomeResult = ReconciledIncome | (Unavailable & { company: CompanyIdentity; fiscalYear: number | null });

/**
 * Loads one reviewed income statement and checks it end to end:
 * company identity, a reviewed fiscal year, structure and arithmetic
 * reconciliation (buildProfitLedgerPresentation). Apple FY2025 additionally
 * keeps the production Profit lesson's filing binding.
 */
export async function loadIncome(company: SupportedCompany, fiscalYear: number): Promise<IncomeResult> {
  const reviewedYears = company.reviewedFiscalYears?.incomeStatement ?? [company.reviewedFiscalYear];
  if (!company.capabilities.incomeStatement || !reviewedYears.includes(fiscalYear)) {
    return { state: "unavailable", company: identity(company), fiscalYear, message: "FinPath hasn’t checked its income statement yet" };
  }
  try {
    const statement = await getCompanyIncomeStatement(company.ticker, fiscalYear);
    if (statement.company.ticker !== company.ticker || statement.company.cik !== company.cik) {
      throw new FinPathApiError("The income statement does not match the selected company.");
    }
    if (statement.statement.fiscalYear !== fiscalYear) {
      throw new FinPathApiError("The income statement is not the requested fiscal year.");
    }
    if (company.ticker === profitContent.ticker && fiscalYear === profitContent.fiscalYear) {
      validateProfitStatementForLesson(statement.statement, {
        fiscalYear: profitContent.fiscalYear,
        accession: profitContent.accession,
      });
    }
    buildProfitLedgerPresentation(statement.statement);
    const derivation = deriveNetProfitMargin(statement.statement);
    const marginEvidence = buildNetProfitMarginEvidence({ incomeStatement: statement, derivation });
    const lines = Object.fromEntries(statement.statement.lines.map((line) => [line.id, line.value])) as Record<
      IncomeStatementLineId,
      number
    >;
    return { state: "available", company: identity(company), statement, lines, derivation, marginEvidence };
  } catch (error) {
    return {
      state: "unavailable",
      company: identity(company),
      fiscalYear,
      message: describe(error, "The income statement is unavailable right now."),
    };
  }
}

export type IncomeLessonData = {
  apple: IncomeResult | null;
  applePriorYear: IncomeResult | null;
  others: IncomeResult[];
  error: string | null;
};

/** Apple's reviewed year, Apple's prior reviewed year (if any), and the other companies. */
export async function loadIncomeLesson(): Promise<IncomeLessonData> {
  const registry = await loadRegistry();
  if (registry.length === 0) {
    return { apple: null, applePriorYear: null, others: [], error: "The company list is unavailable right now." };
  }
  const apple = registry.find((company) => company.ticker === "AAPL") ?? null;
  const appleYears = apple?.reviewedFiscalYears?.incomeStatement ?? (apple ? [apple.reviewedFiscalYear] : []);
  const priorYear = apple ? appleYears.find((year) => year === apple.reviewedFiscalYear - 1) ?? null : null;

  const [appleIncome, applePrior, others] = await Promise.all([
    apple ? loadIncome(apple, apple.reviewedFiscalYear) : Promise.resolve(null),
    apple && priorYear !== null ? loadIncome(apple, priorYear) : Promise.resolve(null),
    Promise.all(
      registry
        .filter((company) => company.ticker !== "AAPL")
        .map((company) => loadIncome(company, company.reviewedFiscalYear)),
    ),
  ]);
  return { apple: appleIncome, applePriorYear: applePrior, others, error: null };
}

/* ---------------- Lessons 2 and 3 · Revenue and growth ---------------- */

export type RevenueLessonData = {
  companies: CompanyIdentity[];
  selected: CompanyIdentity | null;
  /** The V2 lesson's own data for the selected company (Work it through). */
  lessonData: CompanyRevenueData | null;
  /** The same for every reviewed company (by ticker), so lesson 2 can switch company without a reload. */
  lessonDataByTicker: Record<string, CompanyRevenueData | null>;
  /** Every company's Revenue record, for the comparison. */
  all: LatestRevenue[];
  error: string | null;
};

/** `allCompanies`: also load the lesson body for every company (lesson 2 switches company in place). */
export async function loadRevenueLesson(
  query: string | string[] | undefined,
  { allCompanies = false }: { allCompanies?: boolean } = {},
): Promise<RevenueLessonData> {
  const registry = await loadRegistry();
  if (registry.length === 0) {
    return { companies: [], selected: null, lessonData: null, lessonDataByTicker: {}, all: [], error: "The company list is unavailable right now." };
  }
  const selected = resolveCompanyQuery(query, registry);
  const bodies = allCompanies ? registry : [selected];
  const [perCompany, all] = await Promise.all([Promise.all(bodies.map(getCompanyRevenueData)), loadRevenueForAll(registry)]);
  const lessonDataByTicker = Object.fromEntries(bodies.map((company, index) => [company.ticker, perCompany[index]]));
  const lessonData = lessonDataByTicker[selected.ticker] ?? null;
  return { companies: registry.map(identity), selected: identity(selected), lessonData, lessonDataByTicker, all, error: null };
}
