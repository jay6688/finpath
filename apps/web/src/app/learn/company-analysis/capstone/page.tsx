import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { CheckupLesson } from "@/components/lessons/lesson-checkup";
import { loadCheckup } from "@/lib/v3-data-c";

export const metadata: Metadata = {
  title: "Write your own Apple checkup",
  description: "Five lines from Apple's annual SEC filing, and your own view on each.",
};

export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ company?: string | string[] }>;
}) {
  // The checkup is reviewed for Apple only; any other company falls back to it.
  const requested = (await searchParams).company;
  const company = (Array.isArray(requested) ? requested[0] : requested)?.toLowerCase();
  if (company && company !== "aapl") redirect("/learn/company-analysis/capstone");
  return <CheckupLesson data={await loadCheckup()} />;
}
