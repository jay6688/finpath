import type { Metadata } from "next";

import { V3EpsLesson } from "@/components/v3/lesson-per-share";
import { loadPerShareLesson } from "@/lib/v3-data-c";

export const metadata: Metadata = {
  title: "How much profit belongs to each share?",
  description: "Answer the question with a real company's annual SEC filing.",
};

export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ company?: string | string[] }>;
}) {
  return <V3EpsLesson data={await loadPerShareLesson((await searchParams).company, "eps")} />;
}
