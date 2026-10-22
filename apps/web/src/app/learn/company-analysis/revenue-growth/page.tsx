import type { Metadata } from "next";

import { V3GrowthLesson } from "@/components/v3/lesson-revenue";
import { loadRevenueLesson } from "@/lib/v3-data";

export const metadata: Metadata = {
  title: "Is it getting bigger or smaller?",
  description: "Answer the question with a real company's annual SEC filing.",
};

export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ company?: string | string[] }>;
}) {
  return <V3GrowthLesson data={await loadRevenueLesson((await searchParams).company)} />;
}
