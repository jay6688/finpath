import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CompanyPage, ResearchUnavailable } from "@/components/company/company";
import { loadExplore } from "@/lib/v3-explore";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/company/[ticker]">): Promise<Metadata> {
  const { ticker } = await params;
  return {
    title: `${ticker.toUpperCase()} · Explore`,
    description: "A reviewed company's annual SEC records, with sources.",
  };
}

export default async function CompanyResearchPage({ params }: PageProps<"/company/[ticker]">) {
  const { ticker } = await params;
  const data = await loadExplore(ticker);
  if (data.state === "not-found") notFound();
  if (data.state === "registry-unavailable") {
    return (
      <ResearchUnavailable>
        FinPath could not reach its public-data service. No financial values are shown. Try again after the service reconnects.
      </ResearchUnavailable>
    );
  }
  return <CompanyPage data={data} />;
}
