# FinPath V6: the paper desk

Built on `design/v6-paper-desk`. Merging into `main` is the release and needs the
owner's "可以合并".

## The idea

A company's money is paper on a cutting mat. An amount is a strip, and its length
is the amount. Costs are cut off, cash is moved, two years are laid side by side.
Each lesson is a few steps with one button; the last step finishes it.

- White paper ■ is the company's own number, blue paper ▲ is worked out by FinPath,
  orange ● is the learner's own, a dashed outline ○ is not available.
- Every number on the desk opens its source: company, fiscal year, form, filing
  date, link to the SEC, or FinPath's sum.
- Each of the five parts prints one line of the learner's Apple checkup. Lesson 15
  adds the learner's view of each line.

## How it is built

| What | Where |
|---|---|
| Lengths, positions, labels | `lib/paper-scene.ts` (pure, unit-tested) |
| Each lesson's words, scenes, checks | `lib/lesson-scenes/` |
| Desk, card, everything under the desk | `components/paper/` |
| Lesson types, lesson 15, price practice | `components/lessons/` |
| Home's roll (three.js, own chunk) and flat desk | `components/home/` |
| Company pages | `components/company/` |
| Colours and fonts | `styles/theme.css`, `components/paper/fonts.ts` |

Movement is CSS transforms between two layouts. With reduced motion nothing moves.
Without JavaScript every lesson is still readable under "All steps as text".

## Unchanged

Lesson IDs, order and addresses; the progress key and format; hydration; the
company registry; every financial figure and truth rule in `CLAUDE.md`.

## Changed on purpose

- Reaching the last step finishes lessons 1–14. The older triggers inside
  practice still work; lesson 15 keeps its own rule.
- The V2 lesson bodies moved under **Practice more** and **More detail**.
- The V3 charts, fonts and page frame are gone.

## Tests

`tests/browser/steps.spec.mjs` plays every step of every lesson for every company
it offers, at 1440, 390, 360 and 320 px wide. `phone.spec.mjs` guards lesson 5's
hidden answer, Microsoft's exchange-rate line, the checkup sheet, Home without
WebGL, reduced motion and dark mode. `rounding.spec.mjs` checks every sum on
screen. `tests/paper-scene.test.mjs`,
`lesson-plans.test.mjs` and `lesson-words.test.mjs` cover the layout and the words.
