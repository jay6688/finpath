import type { Metadata } from "next";

import { OperatingCashLesson } from "@/components/lessons/lesson-cash";
import { loadOperatingCashLesson } from "@/lib/v3-data-b";

export const metadata: Metadata = {
  title: "Does profit on paper mean cash actually came in?",
  description: "Compare a year’s profit with the cash that really arrived, and see why they differ.",
};

export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ company?: string | string[] }>;
}) {
  return <OperatingCashLesson data={await loadOperatingCashLesson((await searchParams).company)} />;
}
