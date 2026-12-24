import type { Metadata } from "next";

import { ThreeStatementsLesson } from "@/components/lessons/lesson-position";
import { loadThreeStatementsLesson } from "@/lib/v3-data-b";

export const metadata: Metadata = {
  title: "How do the three statements tell one story?",
  description: "Join Apple’s three statements by the two amounts they share.",
};

export const dynamic = "force-dynamic";

export default async function Page() {
  return <ThreeStatementsLesson data={await loadThreeStatementsLesson()} />;
}
