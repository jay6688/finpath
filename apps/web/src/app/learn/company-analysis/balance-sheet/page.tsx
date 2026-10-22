import type { Metadata } from "next";

import { V3BalanceSheetLesson } from "@/components/v3/lesson-position";
import { loadPositionLesson } from "@/lib/v3-data-b";

export const metadata: Metadata = {
  title: "What does it own, and what does it owe?",
  description: "Answer the question with a real company's annual SEC filing.",
};

export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ company?: string | string[] }>;
}) {
  return <V3BalanceSheetLesson data={await loadPositionLesson((await searchParams).company, "balanceSheet")} />;
}
