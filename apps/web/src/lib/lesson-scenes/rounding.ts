// When does a step need "Each figure is rounded on its own"? Only when the figures
// as printed don't add up. A lesson lists what adds up to what, in exact amounts;
// this module reads each step's printed figures and decides. No step says so itself.
import { formatBillions } from "../../components/v3/format.ts";
import { deskRows } from "./desk-words.ts";
import type { LessonPlan, Rich, Step } from "./types.ts";
import { plainText } from "./write.ts";

/** Signed exact amounts that add up to `total`. `gap`: the total is a difference between two amounts. */
export type Sum = { terms: number[]; total: number; gap?: boolean };
type Kind = NonNullable<Step["rounded"]>;

const printed = (amount: number) => formatBillions(Math.abs(amount));
/** What the reader sees, in tenths of a billion, so adding stays exact. */
const tenths = (amount: number) => Math.sign(amount) * Math.round(Number(printed(amount).replace(/[^\d.]/gu, "")) * 10);

/** Do the printed figures miss the printed total? */
export const looksOff = ({ terms, total }: Sum) => terms.reduce((sum, term) => sum + tenths(term), 0) !== tenths(total);

const count = (texts: string[]) => texts.reduce((all, text) => all.set(text, (all.get(text) ?? 0) + 1), new Map<string, number>());

/** The amounts in billions a step prints, on the card and on the desk. */
function figuresIn(step: Step, reply?: Rich): Map<string, number> {
  const { check } = step;
  const words = [...step.say, step.line ?? [], check?.question ?? [], reply ?? []].map((rich) => plainText(rich));
  return count([...words, check?.yes ?? "", check?.no ?? "", ...deskRows(step.scene)].join(" ").match(/\$[\d,]+\.\dB/gu) ?? []);
}

/**
 * A reader checks a sum when all of it is on screen, or when a step brings in the
 * piece that completes it: "$158.1B" on the last step, "+ $1.2B" and "$159.2B" on this one.
 */
function checks(sum: Sum, now: Map<string, number>, before: Map<string, number>): boolean {
  const need = [...count([...sum.terms, sum.total].map(printed))];
  const here = need.filter(([text, times]) => (now.get(text) ?? 0) >= times);
  if (here.length === need.length) return true;
  return here.length >= 2 && here.some(([text]) => !before.has(text)) && need.every(([text, times]) => Math.max(now.get(text) ?? 0, before.get(text) ?? 0) >= times);
}

/** Adds the note to the steps that need one. */
export function withRounding(plan: LessonPlan, sums: Sum[]): LessonPlan {
  // Rounding is only the reason when the exact amounts do add up.
  const off = sums.filter((sum) => sum.terms.reduce((all, term) => all + term, 0) === sum.total && looksOff(sum));
  const before = new Map<string, number>();
  const steps = plan.steps.map((step) => {
    const kind = (reply?: Rich): Kind | undefined => {
      const shown = off.filter((sum) => checks(sum, figuresIn(step, reply), before));
      return shown.length ? (shown.every((sum) => sum.gap) ? "gap" : "sum") : undefined;
    };
    const { toggle } = step;
    const next: Step = toggle
      ? { ...step, toggle: { ...toggle, rounded: { on: kind(toggle.on), off: kind(toggle.off) } } }
      : { ...step, rounded: kind() };
    for (const reply of toggle ? [toggle.on, toggle.off] : [undefined]) {
      for (const [text, times] of figuresIn(step, reply)) before.set(text, Math.max(times, before.get(text) ?? 0));
    }
    return next;
  });
  return { ...plan, steps };
}
