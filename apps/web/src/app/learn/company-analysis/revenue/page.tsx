import type { Metadata } from "next";

import { V3RevenueLesson } from "@/components/v3/lesson-revenue";
import { loadRevenueLesson } from "@/lib/v3-data";

export const metadata: Metadata = {
  title: "How much money came in over one year?",
  description: "Answer the question with a real company's annual SEC filing.",
};

export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ company?: string | string[] }>;
}) {
  return <V3RevenueLesson data={await loadRevenueLesson((await searchParams).company, { allCompanies: true })} />;
}
