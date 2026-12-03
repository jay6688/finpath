import type { Metadata } from "next";

import { V3BusinessModelLesson } from "@/components/v3/lesson-business-model";
import { shortCompanyName } from "@/components/v3/ui";
import { businessModelProfiles } from "@/content/business-models";
import { resolveCompanyQuery } from "@/lib/company-selection";
import { getLesson, lessonQuestionFor } from "@/lib/lesson-catalog";
import { loadBusinessModel } from "@/lib/v3-data";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  searchParams,
}: PageProps<"/learn/company-analysis/business-model">): Promise<Metadata> {
  const companies = businessModelProfiles.map((profile) => profile.company);
  const company = resolveCompanyQuery((await searchParams).company, companies);
  return {
    title: lessonQuestionFor(getLesson("business-model"), shortCompanyName(company.name)),
    description: "See what a company sells, who pays for it, and how that money reaches Revenue.",
  };
}

export default async function BusinessModelPage({
  searchParams,
}: PageProps<"/learn/company-analysis/business-model">) {
  return <V3BusinessModelLesson data={await loadBusinessModel((await searchParams).company)} />;
}
