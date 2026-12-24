"use client";

import { useId, useState, type ReactNode } from "react";

import styles from "./below.module.css";

/** Closed until asked for, but open for a visitor without JavaScript (see below.module.css). */
export function Fold({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <section className={styles.fold} data-open={open || undefined}>
      <h2 className={styles.foldHead}>
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((value) => !value)}>{title}</button>
      </h2>
      <div className={styles.foldBody} id={id}>{children}</div>
    </section>
  );
}
