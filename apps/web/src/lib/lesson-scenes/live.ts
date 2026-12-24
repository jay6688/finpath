// The parts of a step that follow the learner: the guess, the switch in lesson
// 10 and the price in lessons 13 and 14. Runs in the browser; the arithmetic is
// the same reviewed functions the rest of the site uses.
import { calculateEducationalMarketCap } from "../market-cap-learning.ts";
import { calculateEducationalPe } from "../pe-ratio-learning.ts";
import type { Scene, SceneItem } from "../paper-scene.ts";
import type { LiveScene, LiveValue, Step } from "./types.ts";

/** What the learner has done in this lesson. Never saved. */
export type LearnerState = {
  /** Lesson 5: the slider, in dollars out of $100. */
  guess: number;
  /** Lessons with choices: which one, or null when shown without a guess. */
  choice: number | null;
  /** "Just show me": say nothing about a guess. */
  skipped: boolean;
  /** Lessons 13 and 14: whole dollars. */
  price: number;
  /** Lesson 10: count the longer-dated securities. */
  counted: boolean;
};

export const newLearner: LearnerState = { guess: 50, choice: null, skipped: false, price: 200, counted: true };

/** "$2.9T" / "$870.0B", from exact cents. */
export function formatTotal(cents: bigint): string {
  const dollars = Number(cents) / 100;
  return dollars >= 1e12 ? `$${(dollars / 1e12).toFixed(1)}T` : `$${(dollars / 1e9).toFixed(1)}B`;
}

export const marketCap = (shares: number, price: number) => calculateEducationalMarketCap(shares, String(price)).marketCapCents;
export const peRatio = (price: number, eps: string) => calculateEducationalPe(String(price), eps).displayRatio.replace("×", "");

export function liveValue(value: LiveValue, state: LearnerState, facts: { shares?: number; eps?: string | null }): string {
  if (value === "price") return `$${state.price}`;
  if (value === "guess") return `$${state.guess}`;
  if (value === "total") return facts.shares ? formatTotal(marketCap(facts.shares, state.price)) : "…";
  return facts.eps ? peRatio(state.price, facts.eps) : "…";
}

/** The facts a lesson's live sentences need, from whichever step has them. */
export function liveFacts(steps: Step[]): { shares?: number; eps?: string } {
  const facts: { shares?: number; eps?: string } = {};
  for (const { live } of steps) {
    if (live?.kind === "market-cap") facts.shares = live.shares;
    if (live?.kind === "pe") facts.eps = live.eps;
  }
  return facts;
}

const replace = (scene: Scene, id: string, change: (item: SceneItem) => SceneItem): Scene => ({
  ...scene,
  items: scene.items.map((item) => (item.id === id ? change(item) : item)),
});

export function applyLive(scene: Scene, live: LiveScene | undefined, state: LearnerState): Scene {
  if (!live) return scene;
  switch (live.kind) {
    case "flag":
      if (live.cut) {
        if (state.skipped) return scene;
        return { ...scene, items: [...scene.items, { kind: "flag", id: "flag", at: state.guess, place: "beside", text: `You: $${state.guess}` }] };
      }
      return {
        ...scene,
        items: [
          ...scene.items,
          { kind: "flag", id: "flag", at: state.guess, place: "above", text: `Keeps $${state.guess}?` },
          { kind: "pin", id: "pin", at: state.guess },
        ],
      };
    case "count":
      return state.counted ? scene : { ...scene, items: scene.items.map((item) => (live.ids.includes(item.id) ? { ...item, faded: true } : item)) };
    case "market-cap": {
      const noted = replace(scene, "price", (item) => (item.kind === "note" ? { ...item, value: `$${state.price} a share` } : item));
      if (!live.strip) return noted;
      const cents = marketCap(live.shares, state.price);
      return replace(noted, live.strip, (item) =>
        item.kind === "strip" ? { ...item, amount: Number(cents) / 100, value: formatTotal(cents) } : item,
      );
    }
    case "pe": {
      const ratio = peRatio(state.price, live.eps);
      let next = replace(scene, "price", (item) => (item.kind === "strip" ? { ...item, amount: state.price, value: `$${state.price}` } : item));
      if (live.slips) {
        next = replace(next, "slip", (item) => (item.kind === "strip" ? { ...item, amount: state.price } : item));
        next = replace(next, "count", (item) => (item.kind === "caption" ? { ...item, value: ratio } : item));
      }
      return next;
    }
  }
}

/** One neutral sentence about the guess. No scores. */
export function toldSentence(step: Step | undefined, state: LearnerState): string {
  if (!step?.guess || state.skipped || state.choice === null) return "";
  if (state.choice === step.guess.right) return " You guessed that.";
  const choice = step.guess.choices[state.choice];
  return ` You guessed “${step.guess.names ? choice : choice.charAt(0).toLowerCase() + choice.slice(1)}”.`;
}
