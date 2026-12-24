import type { Metadata } from "next";

import { FreeCashLesson } from "@/components/lessons/lesson-cash";
import { loadFreeCashLesson } from "@/lib/v3-data-b";

export const metadata: Metadata = {
  title: "After the investment it needs, how much is left to spend freely?",
  description: "Take the cost of property and equipment out of the cash, and see what is left.",
};

export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ company?: string | string[] }>;
}) {
  return <FreeCashLesson data={await loadFreeCashLesson((await searchParams).company)} />;
}
