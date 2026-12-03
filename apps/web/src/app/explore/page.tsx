import type { Metadata } from "next";

import { V3ExploreDirectory, V3ExploreUnavailable } from "@/components/v3/explore";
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
    return <V3ExploreDirectory companies={companies} revenue={await loadRevenueForAll(companies)} />;
  } catch {
    return <V3ExploreUnavailable />;
  }
}
