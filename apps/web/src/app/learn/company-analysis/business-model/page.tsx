import type { Metadata } from "next";

import { BusinessModelLesson } from "@/components/lessons/lesson-business-model";
import { shortCompanyName } from "@/components/paper/lesson-page";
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
    description: "See who pays a company and what for, one paper ticket per kind of payer.",
  };
}

export default async function BusinessModelPage({
  searchParams,
}: PageProps<"/learn/company-analysis/business-model">) {
  return <BusinessModelLesson data={await loadBusinessModel((await searchParams).company)} />;
}
