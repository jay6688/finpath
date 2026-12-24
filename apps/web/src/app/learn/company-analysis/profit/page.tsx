import type { Metadata } from "next";

import { ProfitLesson } from "@/components/lessons/lesson-income";
import { loadIncomeLesson } from "@/lib/v3-data";

export const metadata: Metadata = {
  title: "Of the money that came in, how much was left at the end?",
  description: "Cut every cost and tax off a year of Apple’s sales and see what is left.",
};

export const dynamic = "force-dynamic";

export default async function Page() {
  return <ProfitLesson data={await loadIncomeLesson()} />;
}
