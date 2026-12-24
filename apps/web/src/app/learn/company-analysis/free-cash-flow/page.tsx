import type { Metadata } from "next";

import { V3FreeCashLesson } from "@/components/v3/lesson-cash";
import { loadFreeCashLesson } from "@/lib/v3-data-b";

export const metadata: Metadata = {
  title: "After the investment it needs, how much is left to spend freely?",
  description: "Answer the question with a real company's annual SEC filing.",
};

export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ company?: string | string[] }>;
}) {
  return <V3FreeCashLesson data={await loadFreeCashLesson((await searchParams).company)} />;
}
