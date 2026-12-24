import type { Metadata } from "next";

import { RevenueLesson } from "@/components/lessons/lesson-revenue";
import { loadRevenueLesson } from "@/lib/v3-data";

export const metadata: Metadata = {
  title: "How much money came in over one year?",
  description: "Unroll one year of sales at Apple, Microsoft and Walmart, and see which strip is longest.",
};

export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ company?: string | string[] }>;
}) {
  return <RevenueLesson data={await loadRevenueLesson((await searchParams).company, { allCompanies: true })} />;
}
