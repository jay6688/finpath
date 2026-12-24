import type { Metadata } from "next";

import { Learn } from "@/components/home/home";

export const metadata: Metadata = {
  title: "Learn",
  description: "Fifteen questions about one real company, ending in a five-line checkup you write yourself.",
};

// The small desks are drawn from the checked records, so not at build time.
export const dynamic = "force-dynamic";

export default function LearnPage() {
  return <Learn />;
}
