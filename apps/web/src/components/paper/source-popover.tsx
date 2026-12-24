"use client";

/* Tap a number to see where it comes from. Built on the browser's own popover,
   so it sits above everything, closes on Escape and on a tap outside, and
   still opens without JavaScript (in the middle of the screen). */

import { useEffect, useId, useRef, useState, type ReactNode, type ToggleEvent } from "react";

import type { Source } from "@/lib/lesson-scenes/types";

import styles from "./paper.module.css";

const WIDTH = 304;
const EDGE = 12;

/** Under the number where there is room, above it near the bottom of the screen. */
function place(button: HTMLElement, panel: HTMLElement) {
  const at = button.getBoundingClientRect();
  const { clientWidth, clientHeight } = document.documentElement;
  const width = Math.min(WIDTH, clientWidth - 2 * EDGE);
  const below = at.bottom < clientHeight * 0.58;
  panel.style.inset = "auto";
  panel.style.width = `${width}px`;
  panel.style.left = `${Math.min(Math.max(EDGE, at.left), clientWidth - width - EDGE)}px`;
  panel.style.top = below ? `${Math.max(EDGE, at.bottom + 8)}px` : "auto";
  panel.style.bottom = below ? "auto" : `${Math.max(EDGE, clientHeight - at.top + 8)}px`;
  panel.style.maxHeight = `${Math.max(140, (below ? clientHeight - at.bottom : at.top) - 8 - EDGE)}px`;
}

export function SourcePopover({ provenance, children }: { provenance: Source; children: ReactNode }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);

  // Stay with the number while the page or a card scrolls under it.
  useEffect(() => {
    if (!open) return;
    const follow = () => button.current && panel.current && place(button.current, panel.current);
    window.addEventListener("scroll", follow, { capture: true, passive: true });
    window.addEventListener("resize", follow);
    return () => {
      window.removeEventListener("scroll", follow, { capture: true });
      window.removeEventListener("resize", follow);
    };
  }, [open]);

  return (
    <span className={styles.source}>
      <button ref={button} type="button" className={styles.sourceButton} popoverTarget={id} aria-expanded={open} aria-controls={id}>
        {children}
        <span className="sr-only"> — show where this number comes from</span>
      </button>
      <span
        ref={panel}
        id={id}
        role="note"
        popover="auto"
        className={styles.sourcePanel}
        onBeforeToggle={(event: ToggleEvent<HTMLSpanElement>) => {
          if (event.newState === "open" && button.current) place(button.current, event.currentTarget);
        }}
        onToggle={(event: ToggleEvent<HTMLSpanElement>) => setOpen(event.newState === "open")}
      >
        <strong>{provenance.role}</strong>
        {provenance.lines.map((line) => (
          <span key={line}>{line}</span>
        ))}
        {provenance.href ? (
          <a href={provenance.href} target="_blank" rel="noreferrer">
            {provenance.hrefLabel ?? "SEC filing"}
          </a>
        ) : null}
      </span>
    </span>
  );
}
