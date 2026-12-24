"use client";

/* The header sits on the cutting mat (transparent, white) on lessons, Home and
   company pages, and on the page everywhere else. Which one it is comes from
   the page itself: a page that opens with a mat marks it with data-topdesk. */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import { lessonCatalog, lessonParts } from "@/lib/lesson-catalog";

import { AppNavigation, destinations } from "./app-navigation";
import styles from "./app-shell.module.css";
import { DisplayMenu } from "./display-menu";

export function SiteHeader() {
  const pathname = usePathname();
  const lesson = lessonCatalog.find((item) => item.href === pathname);
  const part = lessonParts.find((item) => item.number === lesson?.part);
  return (
    <header className={styles.header}>
      <Link className={styles.brand} href="/" aria-label="FinPath home">FinPath</Link>
      {lesson ? (
        <p className={styles.where}>
          <span className={styles.whereLong}>{part ? `Part ${part.number}. ${part.question}` : "Your own checkup"}</span>
          <span className={styles.whereShort}>Lesson {lesson.number}<span> of {lessonCatalog.length}</span></span>
        </p>
      ) : null}
      <AppNavigation variant="desktop" />
      {lesson ? <PagesMenu key={pathname} pathname={pathname} /> : null}
      <DisplayMenu />
    </header>
  );
}

/** Home, Learn and Explore for phones on a lesson, where a bottom bar would cover the card. */
function PagesMenu({ pathname }: { pathname: string }) {
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (event: Event) => {
      const node = menu.current;
      if (!node?.open) return;
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        node.open = false;
        node.querySelector("summary")?.focus();
      } else if (!node.contains(event.target as Node)) node.open = false;
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  return (
    <details className={styles.pages} data-menu="" ref={menu}>
      <summary>Menu</summary>
      <nav aria-label="Pages">
        {destinations.map((item) => (
          <Link key={item.href} href={item.href} aria-current={item.matches(pathname) ? "page" : undefined}>{item.label}</Link>
        ))}
      </nav>
    </details>
  );
}
