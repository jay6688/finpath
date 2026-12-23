"use client";

/* Lesson 2 switches company without leaving the page. The server loads all
   three companies' reviewed data up front; a tap only changes which one is
   shown. The work is split so a slow phone answers at once:
   1. finger down: the chosen button and the headline number (`shown`);
   2. after that has painted and the finger is up: the rest (`selected`);
   3. last: the URL (?company=…), so a reload or a shared link keeps the choice.
   The buttons stay real links for anyone without JavaScript. */

import Link from "next/link";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";

import { RevenueLearning } from "@/components/revenue-learning";
import type { CompanyRevenueData } from "@/lib/company-revenue-data";

import { AnimatedNumber, CountStage, SourcePopover, type Provenance } from "./motion";
import { LessonPager } from "./pager";
import styles from "./v3.module.css";

type Company = { ticker: string; slug: string; name: string };
type Shown = {
  shown: Company;
  /** Finger down: show the choice, change nothing else yet. */
  press: (company: Company) => void;
  /** The press became a scroll or slid off the button: go back. */
  cancel: () => void;
  /** The tap or click itself. */
  choose: (company: Company, href: string) => void;
};

// Two contexts, so a press re-renders only the buttons and the number.
const ShownContext = createContext<Shown | null>(null);
const SelectedContext = createContext<Company | null>(null);

function useShown(): Shown {
  const value = useContext(ShownContext);
  if (!value) throw new Error("CompanyScope is missing");
  return value;
}

function useSelected(): Company {
  const value = useContext(SelectedContext);
  if (!value) throw new Error("CompanyScope is missing");
  return value;
}

export function CompanyScope({ initial, children }: { initial: Company; children: ReactNode }) {
  const [shown, setShown] = useState(initial);
  const [selected, setSelected] = useState(initial);
  const chosen = useRef(initial);
  const frame = useRef(0);
  const timer = useRef(0);

  const clearPending = useCallback(() => {
    cancelAnimationFrame(frame.current);
    window.clearTimeout(timer.current);
  }, []);
  // Leaving the page drops a waiting URL change, so it can't land on the next page.
  useEffect(() => clearPending, [clearPending]);

  const press = useCallback((company: Company) => setShown(company), []);
  const cancel = useCallback(() => setShown(chosen.current), []);
  const choose = useCallback(
    (company: Company, href: string) => {
      clearPending();
      chosen.current = company;
      setShown(company);
      // A timer set inside a frame runs after that frame has painted.
      frame.current = requestAnimationFrame(() => {
        timer.current = window.setTimeout(() => {
          setSelected(company);
          timer.current = window.setTimeout(() => {
            // Passing Next's own history state changes the URL without a router update or re-render.
            window.history.replaceState(window.history.state, "", href);
          });
        });
      });
    },
    [clearPending],
  );

  const value = useMemo(() => ({ shown, press, cancel, choose }), [shown, press, cancel, choose]);
  return (
    <ShownContext.Provider value={value}>
      <SelectedContext.Provider value={selected}>{children}</SelectedContext.Provider>
    </ShownContext.Provider>
  );
}

/** The company buttons: real links, handled in place when JavaScript runs. */
export function CompanyLinks({ companies, hrefs }: { companies: Company[]; hrefs: Record<string, string> }) {
  const { shown, press, cancel, choose } = useShown();
  // Touch and pen answer on contact; a mouse keeps its normal click.
  const onPointerDown = (event: PointerEvent<HTMLAnchorElement>, company: Company) => {
    if (event.pointerType !== "mouse" && event.isPrimary) press(company);
  };
  const onPointerUp = (event: PointerEvent<HTMLAnchorElement>) => {
    if (event.pointerType === "mouse" || !event.isPrimary) return;
    // Lifted outside the button: no click will follow.
    const box = event.currentTarget.getBoundingClientRect();
    const inside =
      event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
    if (!inside) cancel();
  };
  const onClick = (event: MouseEvent<HTMLAnchorElement>, company: Company) => {
    // New tab, new window and the like keep their normal link behaviour.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    choose(company, hrefs[company.slug]);
  };
  return (
    <nav className={styles.switcher} aria-label="Choose a company">
      {companies.map((company) => (
        <Link
          key={company.ticker}
          href={hrefs[company.slug]}
          scroll={false}
          aria-current={company.ticker === shown.ticker ? "page" : undefined}
          title={company.name}
          onPointerDown={(event) => onPointerDown(event, company)}
          onPointerUp={onPointerUp}
          onPointerCancel={cancel}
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
  const selected = useSelected();
  return (
    <div className={styles.forCompany} hidden={selected.ticker !== ticker}>
      {children}
    </div>
  );
}

export type HeroEntry = {
  ticker: string;
  value: number;
  /** "Apple Inc. reported · FY2026" */
  source: string;
  /** "came in from customers in one year (FY2026 · …)" */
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
  const { shown } = useShown();
  const entry = entries.find((item) => item.ticker === shown.ticker);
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
  const selected = useSelected();
  const data = byTicker[selected.ticker];
  return data ? <RevenueLearning key={selected.ticker} {...data} part={part} /> : null;
}

export function CompanyLessonPager({ conceptId }: { conceptId: "revenue" }) {
  const selected = useSelected();
  return <LessonPager conceptId={conceptId} companySlug={selected.slug} completeCurrentOnNext />;
}
