import type { Metadata } from "next";

import { CashDebtLesson } from "@/components/lessons/lesson-position";
import { loadPositionLesson } from "@/lib/v3-data-b";

export const metadata: Metadata = {
  title: "Does it hold more cash, or more borrowings?",
  description: "Lay cash and securities next to borrowings and decide what counts as cash.",
};

export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ company?: string | string[] }>;
}) {
  return <CashDebtLesson data={await loadPositionLesson((await searchParams).company, "cashDebt")} />;
}
