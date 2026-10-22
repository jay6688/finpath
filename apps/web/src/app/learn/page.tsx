import type { Metadata } from "next";

import { V3Learn } from "@/components/v3/home";

export const metadata: Metadata = {
  title: "Learn",
  description: "Fifteen questions about one real company, ending in a five-line checkup you write yourself.",
};

export default function LearnPage() {
  return <V3Learn />;
}
