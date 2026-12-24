"use client";

import { useEffect, useId, useRef, useState } from "react";

import { setDisplayPreferences, useDisplayPreferences } from "./display-preferences";
import styles from "./display-menu.module.css";
import type { ThemeChoice } from "@/lib/display-preferences";

/* All visible copy for this component, in one place for a later translation. */
const copy = {
  button: "Display",
  theme: "Theme",
  themes: { light: "Light", dark: "Dark", system: "System" } satisfies Record<ThemeChoice, string>,
  reduceMotion: "Reduce motion",
  reduceMotionHint: "Your device’s setting also turns this on.",
};

const themeOrder: ThemeChoice[] = ["light", "dark", "system"];

export function DisplayMenu() {
  const preferences = useDisplayPreferences();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className={styles.wrap} ref={wrapRef} data-menu="" data-open={open || undefined}>
      <button
        ref={buttonRef}
        type="button"
        className={styles.button}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        <span aria-hidden="true" className={styles.glyph}>◐</span>
        <span className={styles.word}>{copy.button}</span>
      </button>
      <div id={panelId} className={styles.panel} data-open={open || undefined} hidden={!open}>
        <fieldset className={styles.group}>
          <legend>{copy.theme}</legend>
          <div className={styles.segments}>
            {themeOrder.map((theme) => (
              <label key={theme} className={styles.segment}>
                <input
                  type="radio"
                  name={`${panelId}-theme`}
                  value={theme}
                  checked={preferences.theme === theme}
                  onChange={() => setDisplayPreferences({ theme })}
                />
                <span>{copy.themes[theme]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <button
          type="button"
          role="switch"
          aria-checked={preferences.reduceMotion}
          className={styles.switchRow}
          onClick={() => setDisplayPreferences({ reduceMotion: !preferences.reduceMotion })}
        >
          <span className={styles.switchTrack} aria-hidden="true">
            <span className={styles.switchThumb} />
          </span>
          <span>{copy.reduceMotion}</span>
        </button>
        <p className={styles.hint}>{copy.reduceMotionHint}</p>
      </div>
    </div>
  );
}
