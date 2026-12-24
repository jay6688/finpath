"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { useLearningProgress } from "@/components/learning-progress-provider";
import type { ConceptId } from "@/lib/lesson-catalog";

import { useChosenCompany } from "./company-choice";

/** A link to the lesson before or after, keeping the company on screen where that lesson has it. */
export function LessonLink({
  href,
  companySlug,
  completes,
  className,
  part,
  children,
}: {
  href: string;
  /** Set when the other lesson can show another company. */
  companySlug?: string;
  /** Lesson 2 also counts as done when moving on (kept from V2). */
  completes?: ConceptId;
  className?: string;
  /** The mat colour, when the link is a desk of its own. */
  part?: number;
  children: ReactNode;
}) {
  const { markExplored } = useLearningProgress();
  const chosen = useChosenCompany();
  const slug = companySlug === undefined ? undefined : (chosen?.slug ?? companySlug);
  return (
    <Link className={className} data-part={part} href={slug ? `${href}?company=${slug}` : href} onClick={() => completes && markExplored([completes])}>
      {children}
    </Link>
  );
}
