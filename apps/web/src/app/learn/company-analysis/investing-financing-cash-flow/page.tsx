import type { Metadata } from "next";

import { ActivityLesson } from "@/components/lessons/lesson-cash";
import { loadActivityLesson } from "@/lib/v3-data-b";

export const metadata: Metadata = {
  title: "Where did the cash go?",
  description: "Follow a year’s cash into equipment, shareholders and the bank.",
};

export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ company?: string | string[] }>;
}) {
  return <ActivityLesson data={await loadActivityLesson((await searchParams).company)} />;
}
