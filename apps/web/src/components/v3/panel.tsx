"use client";

import { useEffect, useRef, type ReactNode } from "react";

import styles from "./c2.module.css";

/**
 * An Explore section. Open on desktop; collapsed on phones after hydration so a
 * dense page becomes a list of section headings the learner can open one by one.
 */
export function Panel({
  id,
  title,
  meta,
  wide = false,
  children,
}: {
  id: string;
  title: string;
  meta?: ReactNode;
  wide?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (ref.current && window.matchMedia("(max-width: 640px)").matches) {
      ref.current.open = false;
    }
  }, []);

  return (
    <details ref={ref} open className={`${styles.panel} ${styles.panelDetails} ${wide ? styles.panelWide : ""}`}>
      <summary className={styles.panelHead}>
        <h2 id={id}>{title}</h2>
        {meta ? <span>{meta}</span> : null}
      </summary>
      {children}
    </details>
  );
}
