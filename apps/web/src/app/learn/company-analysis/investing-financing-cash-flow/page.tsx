import type { Metadata } from "next";

import { V3ActivityLesson } from "@/components/v3/lesson-cash";
import { loadActivityLesson } from "@/lib/v3-data-b";

export const metadata: Metadata = {
  title: "Where did the cash go?",
  description: "Answer the question with a real company's annual SEC filing.",
};

export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ company?: string | string[] }>;
}) {
  return <V3ActivityLesson data={await loadActivityLesson((await searchParams).company)} />;
}
