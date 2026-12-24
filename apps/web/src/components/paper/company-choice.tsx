"use client";

/* Lesson 2 switches company without leaving the page. The server sends all
   three companies' reviewed data up front; a tap only changes which one is
   shown. The work is split so a slow phone answers at once:
   1. finger down: the chosen button and the desk (`shown`);
   2. after that has painted and the finger is up: the rest (`selected`);
   3. last: the URL (?company=…), so a reload or a shared link keeps the choice.
   The buttons stay real links for anyone without JavaScript. */

import Link from "next/link";
import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentProps, type MouseEvent, type PointerEvent, type ReactNode,
} from "react";

import type { LessonPlan } from "@/lib/lesson-scenes/types";

import styles from "./lesson.module.css";
import { PaperLesson } from "./paper-lesson";

export type Company = { ticker: string; slug: string; name: string };
type Shown = {
  shown: Company;
  /** Finger down: show the choice, change nothing else yet. */
  press: (company: Company) => void;
  /** The press became a scroll or slid off the button: go back. */
  cancel: () => void;
  /** The tap or click itself. */
  choose: (company: Company, href: string) => void;
};

// Two contexts, so a press re-renders only the card and the desk.
const ShownContext = createContext<Shown | null>(null);
const SelectedContext = createContext<Company | null>(null);

/** The company chosen in place, or null on pages that switch with a normal link. */
export const useChosenCompany = () => useContext(SelectedContext);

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

/** The company buttons: real links, handled in place inside a CompanyScope. */
export function CompanySwitch({ companies, selected, href }: { companies: Company[]; selected: Company; href: string }) {
  const scope = useContext(ShownContext);
  const current = scope?.shown ?? selected;
  // Touch and pen answer on contact; a mouse keeps its normal click.
  const onPointerDown = (event: PointerEvent<HTMLAnchorElement>, company: Company) => {
    if (event.pointerType !== "mouse" && event.isPrimary) scope?.press(company);
  };
  const onPointerUp = (event: PointerEvent<HTMLAnchorElement>) => {
    if (event.pointerType === "mouse" || !event.isPrimary) return;
    // Lifted outside the button: no click will follow.
    const box = event.currentTarget.getBoundingClientRect();
    const inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
    if (!inside) scope?.cancel();
  };
  const onClick = (event: MouseEvent<HTMLAnchorElement>, company: Company) => {
    // New tab, new window and the like keep their normal link behaviour.
    if (!scope || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    scope.choose(company, `${href}?company=${company.slug}`);
  };
  return (
    <nav className={styles.companies} aria-label="Choose a company">
      {companies.map((company) => (
        <Link
          key={company.ticker}
          href={`${href}?company=${company.slug}`}
          scroll={false}
          aria-current={company.ticker === current.ticker ? "page" : undefined}
          onPointerDown={(event) => onPointerDown(event, company)}
          onPointerUp={onPointerUp}
          onPointerCancel={() => scope?.cancel()}
          onClick={(event) => onClick(event, company)}
        >
          <span>{company.name.replace(/,?\s+(Inc\.|Corporation)$/u, "")}</span>
        </Link>
      ))}
    </nav>
  );
}

/** Server-rendered content for one company; hidden while another is chosen. */
export function ForCompany({ ticker, children }: { ticker: string; children: ReactNode }) {
  const selected = useContext(SelectedContext);
  return <div style={{ display: selected && selected.ticker !== ticker ? "none" : "contents" }}>{children}</div>;
}

/** The lesson player for whichever company is chosen in place. */
export function ChosenLesson({
  plans,
  missing,
  ...rest
}: Omit<ComponentProps<typeof PaperLesson>, "plan" | "unavailable"> & { plans: Record<string, LessonPlan | null>; missing: Record<string, ReactNode> }) {
  const scope = useContext(ShownContext);
  const ticker = scope?.shown.ticker ?? "";
  return <PaperLesson {...rest} plan={plans[ticker] ?? null} unavailable={missing[ticker]} />;
}
