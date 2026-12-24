"use client";

import { ViewTransition, type ReactNode } from "react";

/**
 * A short fade with a slight rise when moving to another page (≤300ms).
 * Uses React's <ViewTransition>, which Next.js 16 runs on navigations. Without
 * browser support the page simply switches. Changing only the company on the
 * same page is not a page change, so it doesn't fade; the paper moves instead.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="page-fade" exit="page-fade" default="none">
      {children}
    </ViewTransition>
  );
}
