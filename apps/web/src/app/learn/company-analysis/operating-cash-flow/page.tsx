import type { Metadata } from "next";

import { V3OperatingCashLesson } from "@/components/v3/lesson-cash";
import { loadOperatingCashLesson } from "@/lib/v3-data-b";

export const metadata: Metadata = {
  title: "Does profit on paper mean cash actually came in?",
  description: "Answer the question with a real company's annual SEC filing.",
};

export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ company?: string | string[] }>;
}) {
  return <V3OperatingCashLesson data={await loadOperatingCashLesson((await searchParams).company)} />;
}
