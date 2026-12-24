"use client";

import { useChosenCompany } from "@/components/paper/company-choice";
import { RevenueLearning } from "@/components/revenue-learning";
import type { CompanyRevenueData } from "@/lib/company-revenue-data";

/** The practice for the chosen company (one copy in the page, so no repeated ids). */
export function ChosenRevenueLearning({ byTicker, part }: { byTicker: Record<string, CompanyRevenueData | null>; part: "practice" | "detail" }) {
  const ticker = useChosenCompany()?.ticker ?? "";
  const data = byTicker[ticker];
  return data ? <RevenueLearning key={ticker} {...data} part={part} /> : null;
}
