import type { Metadata } from "next";

import { BalanceSheetLesson } from "@/components/lessons/lesson-position";
import { loadPositionLesson } from "@/lib/v3-data-b";

export const metadata: Metadata = {
  title: "What does it own, and what does it owe?",
  description: "Put what a company owns above what it owes on one day, and see why the two sides match.",
};

export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ company?: string | string[] }>;
}) {
  return <BalanceSheetLesson data={await loadPositionLesson((await searchParams).company, "balanceSheet")} />;
}
