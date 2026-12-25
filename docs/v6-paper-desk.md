# FinPath V6: the paper desk

Live since PR #6. Merging into `main` is the release and needs the owner's
"可以合并" for each change.

## The idea

A company's money is paper on a cutting mat. An amount is a strip, and its length
is the amount. Costs are cut off, cash is moved, two years are laid side by side.
Each lesson is a few steps with one button; the last step finishes it.

- White paper ■ is the company's own number, blue paper ▲ is worked out by FinPath,
  orange ● is the learner's own, a dashed outline ○ is not available.
  The mark stands before a name, never before a number: ▲ there reads as "up".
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

## On a phone

Under 900px the desk lies above the card and both fit one screen.

- **An answer leaves the desk alone.** The explanation under the answers makes the
  page longer, not the desk lower (`components/paper/steady-desk.ts`). The button
  stays at the bottom of the screen, and the page moves just enough to show the
  explanation.
- **Lesson 15's last two steps are a long page.** The sheet is shown whole at normal
  size, seen from its top, and the card follows it. Here the button does not stick
  to the bottom of the screen but comes at the end of the card, so the first thing
  under the sheet is the sentence that says what is left to do. Lines 1 to 5
  still go one at a time on one screen. From 900px the sheet shrinks to fit the desk.
- A label next to its own strip keeps 12px from every other strip at that height;
  closer, it reads as the other one's name.

## "Each figure is rounded on its own"

Shown on a card only when the printed figures don't add up. Each lesson lists its
sums in exact amounts; `lib/lesson-scenes/rounding.ts` compares what is printed.
Lesson 8's $145.1B − $9.0B = $136.1B has no note, lesson 4's tax step has one.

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
it offers, at 1440, 390, 360 and 320 px wide, also after a wrong answer. It checks
that an answer leaves the desk as it was, and that lesson 15's sheet is whole and
readable. `phone.spec.mjs` guards lesson 5's
hidden answer, Microsoft's exchange-rate line, the checkup sheet, Home without
WebGL, reduced motion and dark mode. `rounding.spec.mjs` checks every sum on
screen. `tests/paper-scene.test.mjs`, `lesson-rounding.test.mjs`,
`lesson-plans.test.mjs` and `lesson-words.test.mjs` cover the layout and the words.
