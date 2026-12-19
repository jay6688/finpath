"use client";

/* Lesson 2 switches company without leaving the page. The server loads all
   three companies' reviewed data up front; a tap only changes which one is
   shown, so the change starts on the next frame (it used to wait for a full
   server round trip). The URL still follows the choice (?company=…), so a
   reload, a shared link and the pager keep it, and the buttons stay real
   links for anyone without JavaScript. */

import Link from "next/link";
import { createContext, useContext, useState, type MouseEvent, type ReactNode } from "react";

import { RevenueLearning } from "@/components/revenue-learning";
import type { CompanyRevenueData } from "@/lib/company-revenue-data";

import { AnimatedNumber, CountStage, SourcePopover, type Provenance } from "./motion";
import { LessonPager } from "./pager";
import styles from "./v3.module.css";

type Company = { ticker: string; slug: string; name: string };
type Scope = { selected: Company; select: (company: Company) => void };

const ScopeContext = createContext<Scope | null>(null);

function useScope(): Scope {
  const scope = useContext(ScopeContext);
  if (!scope) throw new Error("CompanyScope is missing");
  return scope;
}

export function CompanyScope({ initial, children }: { initial: Company; children: ReactNode }) {
  const [selected, setSelected] = useState(initial);
  return <ScopeContext.Provider value={{ selected, select: setSelected }}>{children}</ScopeContext.Provider>;
}

/** The company buttons: real links, handled in place when JavaScript runs. */
export function CompanyLinks({ companies, hrefs }: { companies: Company[]; hrefs: Record<string, string> }) {
  const { selected, select } = useScope();
  const onClick = (event: MouseEvent<HTMLAnchorElement>, company: Company) => {
    // New tab, new window and the like keep their normal link behaviour.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    select(company);
    window.history.replaceState(window.history.state, "", hrefs[company.slug]);
  };
  return (
    <nav className={styles.switcher} aria-label="Choose a company">
      {companies.map((company) => (
        <Link
          key={company.ticker}
          href={hrefs[company.slug]}
          scroll={false}
          aria-current={company.ticker === selected.ticker ? "page" : undefined}
          title={company.name}
          onClick={(event) => onClick(event, company)}
        >
          {company.ticker}
        </Link>
      ))}
    </nav>
  );
}

/** Server-rendered content for one company; hidden while another is chosen. */
export function ForCompany({ ticker, children }: { ticker: string; children: ReactNode }) {
  const { selected } = useScope();
  return (
    <div className={styles.forCompany} hidden={selected.ticker !== ticker}>
      {children}
    </div>
  );
}

export type HeroEntry = {
  ticker: string;
  value: number;
  /** "Apple Inc. reported · FY2025" */
  source: string;
  /** "came in from customers in one year (FY2025 · …)" */
  note: string;
  /** For the counting frame's accessible name. */
  label: string;
  provenance: Provenance;
};

/**
 * Lesson 2's headline number. One number for all three companies, so a
 * switch morphs it from the old value to the new one (≤ 300ms). Same markup
 * and classes as ui.tsx's <Num kind="reported" size="xl">.
 */
export function CompanyRevenueHero({ entries }: { entries: HeroEntry[] }) {
  const { selected } = useScope();
  const entry = entries.find((item) => item.ticker === selected.ticker);
  if (!entry) return null;
  return (
    <CountStage label={entry.label}>
      <span className={`${styles.num} ${styles.numReported} ${styles.num_xl}`}>
        <span className={styles.numSource}>
          <span aria-hidden="true">■</span> {entry.source}
        </span>
        <span className={styles.numValue}>
          <SourcePopover provenance={entry.provenance}>
            <AnimatedNumber value={entry.value} format="billions" />
          </SourcePopover>
        </span>
        <span className={styles.numNote}>{entry.note}</span>
      </span>
    </CountStage>
  );
}

/** The V2 lesson body for the chosen company (one copy in the page, so no repeated ids). */
export function CompanyRevenueLearning({
  byTicker,
  part,
}: {
  byTicker: Record<string, CompanyRevenueData | null>;
  part: "practice" | "detail";
}) {
  const { selected } = useScope();
  const data = byTicker[selected.ticker];
  return data ? <RevenueLearning key={selected.ticker} {...data} part={part} /> : null;
}

export function CompanyLessonPager({ conceptId }: { conceptId: "revenue" }) {
  const { selected } = useScope();
  return <LessonPager conceptId={conceptId} companySlug={selected.slug} completeCurrentOnNext />;
}
