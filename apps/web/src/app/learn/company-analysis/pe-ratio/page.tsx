import type { Metadata } from "next";

import { PeLesson } from "@/components/lessons/lesson-per-share";
import { loadPerShareLesson } from "@/lib/v3-data-c";

export const metadata: Metadata = {
  title: "How many times its yearly earnings is the price you choose?",
  description: "Lay one year of earnings per share along a price you choose, and count.",
};

export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ company?: string | string[] }>;
}) {
  return <PeLesson data={await loadPerShareLesson((await searchParams).company, "pe")} />;
}
