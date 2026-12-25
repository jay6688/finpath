// What a lesson page hands to the browser: plain data, no functions. A step is
// one or two sentences, one button and one change on the desk.
import type { Evidence, Scene } from "../paper-scene.ts";

/** What a figure's popover shows about where it came from. */
export type Source = { role: string; lines: string[]; href?: string; hrefLabel?: string };

/** Values that depend on what the learner did; filled in by live.ts. */
export type LiveValue = "price" | "total" | "ratio" | "guess";

export type Piece =
  | string
  /** A figure, with the evidence class it has on the desk. */
  | { figure: string; ev: Evidence; source?: string }
  /** The lesson's new word. */
  | { term: string }
  | { live: LiveValue; ev: Evidence };

export type Rich = Piece[];

export type StepIcon = "cut" | "roll" | "tape" | "mark" | "print";

export type LiveScene =
  /** Lesson 5: the learner's flag on the $100 strip. */
  | { kind: "flag"; cut: boolean }
  /** Lesson 10: count the longer-dated securities, or not. */
  | { kind: "count"; ids: string[] }
  /** Lesson 13: price × shares. */
  | { kind: "market-cap"; shares: number; strip: string | null }
  /** Lesson 14: price ÷ earnings per share. */
  | { kind: "pe"; eps: string; slips: boolean };

export type Step = {
  /** Stable meaning of the step: another company's step with the same id takes its place. */
  id: string;
  /** Other steps that mean nearly the same, when the other company has different steps. */
  like?: string[];
  say: Rich[];
  /** The printed figures don’t add up here: say why. Worked out by rounding.ts, never written by hand. */
  rounded?: "sum" | "gap";
  button?: string;
  icon?: StepIcon;
  scene: Scene;
  live?: LiveScene;
  /** A guess before the paper moves. `right` was computed for this company. */
  guess?: { choices: string[]; right: number; names?: boolean };
  /** Add one neutral sentence about the guess after the first paragraph. */
  told?: boolean;
  slider?: { sets: "guess" | "price"; label: string; min: number; max: number; step: number };
  toggle?: { label: string; on: Rich; off: Rich; /** Like `rounded`, for each side of the switch. */ rounded?: { on?: "sum" | "gap"; off?: "sum" | "gap" } };
  check?: { question: Rich; choices: string[]; answer: number; yes: string; no: string };
  /** "You can now say" and the sentence. */
  line?: Rich;
  /** Small print under the sentence. */
  note?: string;
  /** Print this part's line on the checkup sheet. */
  prints?: 1 | 2 | 3 | 4 | 5;
};

export type LessonPlan = {
  company: { ticker: string; slug: string; name: string };
  question: string;
  sources: Record<string, Source>;
  steps: Step[];
};

/** The checkup sheet: a line is null while its records can’t be loaded. */
export type CheckupSheet = { fiscalYear: number | null; eps: string | null; lines: Array<Rich | null>; sources: Record<string, Source> };
