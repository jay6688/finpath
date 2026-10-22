import type { Metadata } from "next";

import { V3CashDebtLesson } from "@/components/v3/lesson-position";
import { loadPositionLesson } from "@/lib/v3-data-b";

export const metadata: Metadata = {
  title: "Does it hold more cash, or more borrowings?",
  description: "Answer the question with a real company's annual SEC filing.",
};

export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ company?: string | string[] }>;
}) {
  return <V3CashDebtLesson data={await loadPositionLesson((await searchParams).company, "cashDebt")} />;
}
