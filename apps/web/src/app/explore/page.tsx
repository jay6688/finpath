import type { Metadata } from "next";

import { CompanyDirectory, ResearchUnavailable } from "@/components/company/company";
import { getSupportedCompanies } from "@/lib/api";
import { loadRevenueForAll } from "@/lib/v3-data";

export const metadata: Metadata = {
  title: "Explore Companies",
  description: "Read a checked company's annual SEC records, with sources.",
};

export const dynamic = "force-dynamic";

export default async function ExplorePage() {
  try {
    const companies = await getSupportedCompanies();
    return <CompanyDirectory companies={companies} revenue={await loadRevenueForAll(companies)} />;
  } catch {
    return <ResearchUnavailable>FinPath could not reach its list of checked companies. No company or number has been put in its place.</ResearchUnavailable>;
  }
}
