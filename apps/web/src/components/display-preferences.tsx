"use client";

import { useEffect, useSyncExternalStore } from "react";

import {
  DISPLAY_PREFERENCES_KEY,
  defaultDisplayPreferences,
  parseDisplayPreferences,
  type DisplayPreferences,
} from "@/lib/display-preferences";

/* A tiny store over localStorage and the two media queries. The <html>
   attributes set by the head script are the source of truth for what is shown;
   this store keeps them current when the visitor or the system changes. */

const listeners = new Set<() => void>();
let cached: DisplayPreferences | null = null;

function read(): DisplayPreferences {
  if (cached) return cached;
  try {
    cached = parseDisplayPreferences(window.localStorage.getItem(DISPLAY_PREFERENCES_KEY));
  } catch {
    cached = defaultDisplayPreferences;
  }
  return cached;
}

const media = (query: string) => (typeof window === "undefined" ? null : window.matchMedia(query));

function apply(preferences: DisplayPreferences) {
  const root = document.documentElement;
  const dark = media("(prefers-color-scheme: dark)")?.matches ?? false;
  const theme = preferences.theme === "system" ? (dark ? "dark" : "light") : preferences.theme;
  if (root.getAttribute("data-theme") !== theme) {
    // Switch in one frame: no colour transitions while the palette changes.
    root.setAttribute("data-theme-switching", "");
    root.setAttribute("data-theme", theme);
    requestAnimationFrame(() => requestAnimationFrame(() => root.removeAttribute("data-theme-switching")));
  }
  const systemReduce = media("(prefers-reduced-motion: reduce)")?.matches ?? false;
  root.setAttribute("data-motion", preferences.reduceMotion || systemReduce ? "reduce" : "full");
}

function emit() {
  for (const listener of listeners) listener();
}

export function setDisplayPreferences(next: Partial<DisplayPreferences>) {
  cached = { ...read(), ...next };
  try {
    window.localStorage.setItem(DISPLAY_PREFERENCES_KEY, JSON.stringify(cached));
  } catch {
    // Private mode or storage off: the choice still applies to this visit.
  }
  apply(cached);
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const schemes = [media("(prefers-color-scheme: dark)"), media("(prefers-reduced-motion: reduce)")];
  const onSystem = () => {
    apply(read());
    emit();
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key !== DISPLAY_PREFERENCES_KEY) return;
    cached = null;
    onSystem();
  };
  schemes.forEach((query) => query?.addEventListener("change", onSystem));
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    schemes.forEach((query) => query?.removeEventListener("change", onSystem));
    window.removeEventListener("storage", onStorage);
  };
}

export function useDisplayPreferences(): DisplayPreferences {
  return useSyncExternalStore(subscribe, read, () => defaultDisplayPreferences);
}

/* ---------- reduced motion ---------- */

const motionListeners = new Set<() => void>();
let motionObserver: MutationObserver | null = null;

function subscribeMotion(listener: () => void) {
  motionListeners.add(listener);
  if (!motionObserver) {
    motionObserver = new MutationObserver(() => motionListeners.forEach((fn) => fn()));
    motionObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
  }
  return () => {
    motionListeners.delete(listener);
  };
}

const readMotion = () => document.documentElement.getAttribute("data-motion") === "reduce";

/**
 * True when motion should be reduced: the system setting or the site's switch.
 * On the server it is true, so the first render is always the final, still state.
 */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribeMotion, readMotion, () => true);
}

/** Keeps <html> attributes current when the system setting changes mid-visit. */
export function DisplayPreferencesSync() {
  const preferences = useDisplayPreferences();
  useEffect(() => {
    apply(preferences);
  }, [preferences]);
  return null;
}
