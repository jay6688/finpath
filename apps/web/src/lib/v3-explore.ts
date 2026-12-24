// Server-side data for the V3 Explore page of one reviewed company. Every block
// is gated by that company's own registry capability and reuses the loader the
// lessons use; a block the company isn't reviewed for comes back as "missing",
// never as 0 and never borrowed from another company.
import {
  getSupportedCompanies,
  type AnnualFinancialFact,
  type CompanyEarningsPerShare,
  type CompanySharesOutstanding,
  type SupportedCompany,
} from "@/lib/api";
import type { CashChain } from "@/lib/cash-chain";
import { findSupportedCompany } from "@/lib/company-selection";
import { getCompanyRevenueData } from "@/lib/company-revenue-data";
import { buildRevenueGrowthRows, type RevenueGrowthRow } from "@/lib/history-insight";
import { loadIncome, type IncomeResult, type Unavailable } from "@/lib/v3-data";
import { loadCashChain, loadPosition, type PositionEntry } from "@/lib/v3-data-b";
import { loadPerShareLesson } from "@/lib/v3-data-c";

export type Missing = { state: "missing"; message: string };

export type ExploreData = {
  state: "available";
  companies: SupportedCompany[];
  company: SupportedCompany;
  revenue:
    | {
        state: "available";
        series: AnnualFinancialFact[];
        growth: RevenueGrowthRow[];
        newerFiling: { filedAt: string; accession: string } | null;
      }
    | Unavailable;
  income: IncomeResult | Missing;
  /** Reviewed cash flow, with its activity totals and free cash flow. */
  cash: { state: "available"; data: CashChain } | Unavailable | Missing;
  position: PositionEntry | Missing;
  eps: { state: "available"; response: CompanyEarningsPerShare } | Unavailable | Missing;
  shares: { state: "available"; response: CompanySharesOutstanding } | Unavailable | Missing;
};

const missing = (what: string): Missing => ({ state: "missing", message: `No reviewed ${what} for this company yet.` });

export async function loadExplore(
  ticker: string,
): Promise<ExploreData | { state: "registry-unavailable" } | { state: "not-found" }> {
  let companies: SupportedCompany[];
  try {
    companies = await getSupportedCompanies();
  } catch {
    return { state: "registry-unavailable" };
  }
  const company = findSupportedCompany(ticker, companies);
  if (!company) return { state: "not-found" };
  const can = company.capabilities;

  const [revenueData, income, cash, position, perShare] = await Promise.all([
    getCompanyRevenueData(company),
    can.incomeStatement ? loadIncome(company, company.reviewedFiscalYear) : Promise.resolve(missing("income statement")),
    can.cashFlow ? loadCashChain(company) : Promise.resolve(missing("cash flow statement")),
    can.balanceSheet ? loadPosition(company) : Promise.resolve(missing("balance sheet")),
    can.earningsPerShare || can.sharesOutstanding
      ? loadPerShareLesson(company.slug, can.earningsPerShare ? "eps" : "market-cap")
      : Promise.resolve(null),
  ]);

  // The per-share loader falls back to a default company for an unknown query;
  // Explore only accepts records for the company on the page.
  const ownPerShare = perShare?.selected?.ticker === company.ticker ? perShare : null;

  const revenue: ExploreData["revenue"] =
    revenueData.overview && revenueData.overview.series.length > 0
      ? {
          state: "available",
          series: revenueData.overview.series,
          growth: buildRevenueGrowthRows(revenueData.overview.series),
          newerFiling: revenueData.overview.newerAnnualFiling ?? null,
        }
      : { state: "unavailable", message: revenueData.dataError ?? "Revenue history is unavailable right now." };

  const pick = <T,>(
    capable: boolean,
    what: string,
    loaded: { state: "available"; response: T } | Unavailable | null | undefined,
  ): { state: "available"; response: T } | Unavailable | Missing =>
    !capable ? missing(what) : (loaded ?? { state: "unavailable", message: `The ${what} is unavailable right now.` });

  return {
    state: "available",
    companies,
    company,
    revenue,
    income,
    cash,
    position,
    eps: pick(can.earningsPerShare, "EPS", ownPerShare?.eps),
    shares: pick(can.sharesOutstanding, "shares outstanding", ownPerShare?.shares),
  };
}
