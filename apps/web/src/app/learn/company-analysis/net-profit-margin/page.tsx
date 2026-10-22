import type { Metadata } from "next";

import { V3MarginLesson } from "@/components/v3/lesson-income";
import { loadIncomeLesson } from "@/lib/v3-data";

export const metadata: Metadata = {
  title: "Out of every $100 in sales, how much does Apple keep?",
  description: "Answer the question with Apple's reviewed annual income statement.",
};

export const dynamic = "force-dynamic";

export default async function Page() {
  return <V3MarginLesson data={await loadIncomeLesson()} />;
}
