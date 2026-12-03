import type { Metadata } from "next";

import { V3ThreeStatementsLesson } from "@/components/v3/lesson-position";
import { loadThreeStatementsLesson } from "@/lib/v3-data-b";

export const metadata: Metadata = {
  title: "How do the three statements tell one story?",
  description: "Answer the question with a real company's annual SEC filing.",
};

export const dynamic = "force-dynamic";

export default async function Page() {
  return <V3ThreeStatementsLesson data={await loadThreeStatementsLesson()} />;
}
