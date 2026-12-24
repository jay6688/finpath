import type { Metadata } from "next";

import { GrowthLesson } from "@/components/lessons/lesson-revenue";
import { loadRevenueLesson } from "@/lib/v3-data";

export const metadata: Metadata = {
  title: "Is it getting bigger or smaller?",
  description: "Lay last year’s sales next to this year’s, cut the extra and turn it into a percentage.",
};

export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ company?: string | string[] }>;
}) {
  return <GrowthLesson data={await loadRevenueLesson((await searchParams).company)} />;
}
