import type { Metadata } from "next";

import { MarketCapLesson } from "@/components/lessons/lesson-per-share";
import { loadPerShareLesson } from "@/lib/v3-data-c";

export const metadata: Metadata = {
  title: "If each share cost $X, what would the whole company cost?",
  description: "Choose a price for one share and see what the whole company would cost.",
};

export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ company?: string | string[] }>;
}) {
  return <MarketCapLesson data={await loadPerShareLesson((await searchParams).company, "market-cap")} />;
}
