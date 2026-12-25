"use client";

/* On a phone the desk lies above the card and gets the height the card leaves
   over. A reply under the answers would take some of that height away and move
   the paper and its labels. So the desk keeps the height it had before the
   reply, and the page gets longer instead. */

import { useEffect, useLayoutEffect, type RefObject } from "react";

/** Below this width the card lies under the desk (lesson.module.css). */
export const cardIsBelow = () => window.matchMedia("(max-width: 899px)").matches;

/** The page got longer on this step: start the next one from the top of the desk. */
export function toDeskTop() {
  if (cardIsBelow()) window.scrollTo({ top: 0, behavior: "instant" });
}

/** `reply`: the words that just appeared under the answers, or "". */
export function useSteadyDesk(lesson: RefObject<HTMLElement | null>, reply: string) {
  useLayoutEffect(() => {
    const root = lesson.current;
    if (!root) return;
    const release = () => {
      delete root.dataset.grown;
      root.style.removeProperty("--desk");
    };
    const hold = () => {
      release();
      if (!reply || !cardIsBelow()) return;
      // How high is the desk without the reply? Measured before anything is painted.
      root.dataset.unanswered = "";
      const height = root.querySelector("[data-stage-space]")?.getBoundingClientRect().height ?? 0;
      delete root.dataset.unanswered;
      if (!height) return;
      root.style.setProperty("--desk", `${height}px`);
      root.dataset.grown = "";
    };
    hold();
    window.addEventListener("resize", hold);
    return () => window.removeEventListener("resize", hold);
  }, [lesson, reply]);

  // The button stays at the bottom of the screen, over the end of the card: bring the reply out from under it.
  useEffect(() => {
    const root = lesson.current;
    if (!root || !reply || !cardIsBelow()) return;
    const words = root.querySelector("[data-reply]")?.getBoundingClientRect();
    const foot = root.querySelector("[data-foot]")?.getBoundingClientRect();
    if (words && foot && words.bottom > foot.top) window.scrollBy({ top: Math.ceil(words.bottom - foot.top) });
  }, [lesson, reply]);
}
