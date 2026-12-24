# FinPath Redesign V3

> History. The lesson pages were rebuilt as the V6 paper desk; see
> [`v6-paper-desk.md`](v6-paper-desk.md).

Built on `redesign-v3-rollout` from the c2 prototype, in four phases (A–D),
each reviewed by the owner. Not merged into `main` until the owner says
"可以合并"; merging is the release.

## What changed

- One visual language: Syne titles, Manrope body, Inter Tight numbers, and
  evidence marks ■ reported (navy), ▲ calculated (sky), ● you chose (orange),
  ○ not available.
- Home, Learn, all 15 lessons, `/explore` and the three company pages use the
  V3 frame. Lessons are questions, grouped into five Parts; each Part fills
  one line of a five-line Apple checkup written in lesson 15.
- Every lesson follows one skeleton (see `CLAUDE.md`, "Lesson structure").
  The V2 teaching bodies were split into practice and More detail; no
  teaching content was removed.
- Lesson 10 practises the definition of cash with a maturity switch.
  Lessons 13–14 take a price the learner chooses; nothing is saved or fetched.
- The checkup keeps the Capstone draft model, storage key and completion rule.
- Explore shows each company's records as sourced tables, gated by that
  company's own reviewed capabilities.
- Removed: the V2 lesson shell and navigation, V2 Explore workspace, snapshots
  and Revenue dossier, the V2 Capstone screen, and 776 unused global CSS rules.

## Unchanged contracts

Lesson IDs and hrefs, progress key and format (`finpath.learning-progress`,
v1, stored by ID), hydration, per-lesson completion triggers, the company
registry, and every financial truth rule in `CLAUDE.md`.

## Validation (phase D, local)

- Web tests: 213 passed. TypeScript, production build, API tests and
  `git diff --check`: see the phase D report for the exact run.
- All routes at 1440, 768, 390 and 320 px: one H1, no page-level horizontal
  overflow, no text below 3:1 contrast in the automated audit, no console
  errors on fresh loads. Every interactive control is a native button, link or
  input. Screenshots: `finpath-redesign/rollout/phase-D/`.
- Not done: manual physical-keyboard walkthrough and real-phone testing; the
  owner is testing on a phone from the Vercel preview.
