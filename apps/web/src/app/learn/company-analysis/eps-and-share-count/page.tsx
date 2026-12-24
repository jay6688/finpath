import type { Metadata } from "next";

import { EpsLesson } from "@/components/lessons/lesson-per-share";
import { loadPerShareLesson } from "@/lib/v3-data-c";

export const metadata: Metadata = {
  title: "How much profit belongs to each share?",
  description: "Divide a year’s profit into slips, one for every share.",
};

export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ company?: string | string[] }>;
}) {
  return <EpsLesson data={await loadPerShareLesson((await searchParams).company, "eps")} />;
}
