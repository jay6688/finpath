import type { Metadata } from "next";

import { MarginLesson } from "@/components/lessons/lesson-income";
import { loadIncomeLesson } from "@/lib/v3-data";

export const metadata: Metadata = {
  title: "Out of every $100 in sales, how much does Apple keep?",
  description: "Shrink a year of Apple’s sales to $100, guess what it keeps, then cut the strip.",
};

export const dynamic = "force-dynamic";

export default async function Page() {
  return <MarginLesson data={await loadIncomeLesson()} />;
}
