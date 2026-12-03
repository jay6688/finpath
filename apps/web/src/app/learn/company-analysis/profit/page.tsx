import type { Metadata } from "next";

import { V3ProfitLesson } from "@/components/v3/lesson-income";
import { loadIncomeLesson } from "@/lib/v3-data";

export const metadata: Metadata = {
  title: "Of the money that came in, how much was left at the end?",
  description: "Answer the question with Apple's reviewed annual income statement.",
};

export const dynamic = "force-dynamic";

export default async function Page() {
  return <V3ProfitLesson data={await loadIncomeLesson()} />;
}
