// V3.1 prototype: motion, dark mode and colour-meaning rules.
// Source-reading checks plus a few behavioural ones (the head script and the
// formatters run for real).
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

import { formatPerHundred, formatSignedBillions, formatWholeDollars } from "../src/components/v3/format.ts";
import {
  DISPLAY_PREFERENCES_KEY,
  defaultDisplayPreferences,
  displayPreferencesScript,
  parseDisplayPreferences,
} from "../src/lib/display-preferences.ts";

const readSource = (relativePath) => readFile(new URL(`../src/${relativePath}`, import.meta.url), "utf8");
/** Code only: comments may explain what a file does not do. */
const stripComments = (source) => source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

/* ---------------- display preferences ---------------- */

test("display preferences live on their own key and default to the system", () => {
  assert.equal(DISPLAY_PREFERENCES_KEY, "finpath.display-preferences");
  assert.deepEqual(defaultDisplayPreferences, { theme: "system", reduceMotion: false });
  assert.deepEqual(parseDisplayPreferences('{"theme":"dark","reduceMotion":true}'), { theme: "dark", reduceMotion: true });
  // Anything unexpected falls back to the defaults rather than throwing.
  assert.deepEqual(parseDisplayPreferences("not json"), defaultDisplayPreferences);
  assert.deepEqual(parseDisplayPreferences('{"theme":"blue","reduceMotion":"yes"}'), defaultDisplayPreferences);
});

test("theme, motion and the new heroes never touch learning progress", async () => {
  for (const file of [
    "lib/display-preferences.ts",
    "components/display-preferences.tsx",
    "components/display-menu.tsx",
    "components/v3/motion.tsx",
    "components/v3/hero-flow.tsx",
    "components/v3/hero-guess.tsx",
    "components/v3/hero-waterfall.tsx",
  ]) {
    const source = stripComments(await readSource(file));
    assert.doesNotMatch(source, /learning-progress|LEARNING_PROGRESS|markExplored|markConceptsExplored/, file);
  }
});

/** Runs the <head> script against a fake document, localStorage and media queries. */
function runHeadScript({ stored = null, systemDark = false, systemReduce = false }) {
  const attributes = {};
  const context = {
    localStorage: { getItem: (key) => (key === DISPLAY_PREFERENCES_KEY ? stored : null) },
    matchMedia: (query) => ({
      matches: query.includes("prefers-color-scheme: dark") ? systemDark : query.includes("prefers-reduced-motion") ? systemReduce : false,
    }),
    document: { documentElement: { setAttribute: (name, value) => (attributes[name] = value) } },
  };
  vm.runInNewContext(displayPreferencesScript, context);
  return attributes;
}

test("the head script picks the theme before paint: saved choice first, else the system", () => {
  assert.deepEqual(runHeadScript({}), { "data-theme": "light", "data-motion": "full" });
  assert.equal(runHeadScript({ systemDark: true })["data-theme"], "dark");
  assert.equal(runHeadScript({ stored: '{"theme":"light"}', systemDark: true })["data-theme"], "light");
  assert.equal(runHeadScript({ stored: '{"theme":"dark"}' })["data-theme"], "dark");
  assert.equal(runHeadScript({ stored: '{"theme":"system"}', systemDark: true })["data-theme"], "dark");
});

test("reduced motion is on if either the system setting or the site switch is on", () => {
  assert.equal(runHeadScript({ systemReduce: true })["data-motion"], "reduce");
  assert.equal(runHeadScript({ stored: '{"reduceMotion":true}' })["data-motion"], "reduce");
  assert.equal(runHeadScript({ stored: '{"reduceMotion":false}', systemReduce: true })["data-motion"], "reduce");
  assert.equal(runHeadScript({ stored: "broken" })["data-motion"], "full");
});

test("the layout runs the theme script in <head> and allows the html attributes to differ", async () => {
  const layout = await readSource("app/layout.tsx");
  assert.match(layout, /<head>[\s\S]*?<script dangerouslySetInnerHTML=\{\{ __html: displayPreferencesScript \}\} \/>\s*<\/head>/);
  assert.match(layout, /suppressHydrationWarning/);
  assert.match(layout, /import "@\/styles\/theme\.css";/);
});

/* ---------------- tokens ---------------- */

test("motion durations are tokens (150/300/600ms, all under 1s) with one easing", async () => {
  const theme = await readSource("styles/theme.css");
  assert.match(theme, /--motion-fast: 150ms;/);
  assert.match(theme, /--motion-base: 300ms;/);
  assert.match(theme, /--motion-slow: 600ms;/);
  assert.match(theme, /--motion-ease: cubic-bezier\(0\.2, 0, 0, 1\);/);
  const motion = await readSource("components/v3/motion.tsx");
  assert.match(motion, /motionMs = \{ fast: 150, base: 300, slow: 600 \}/);
});

test("the dark theme gives every V3 colour token a night value, with a deep navy background", async () => {
  const theme = await readSource("styles/theme.css");
  const dark = theme.match(/:root\[data-theme="dark"\] \{[^}]*\}/)?.[0] ?? "";
  for (const token of ["bone", "paper", "ink", "ink-soft", "rule", "navy", "on-navy", "orange", "orange-text", "sky", "sky-deep", "sky-edge", "grey", "focus"]) {
    assert.match(dark, new RegExp(`--t-${token}:`), token);
  }
  assert.match(dark, /--t-bone: #0d1226;/);
  // Text is warm light, not pure white.
  assert.doesNotMatch(dark, /--t-ink: #fff(fff)?;/i);
  // --trust gets a dark value; its light value and uses are unchanged.
  assert.match(dark, /--trust:/);
});

/* ---------------- motion rules ---------------- */

test("count-ups: moving digits are aria-hidden and the final value is always in the text", async () => {
  const motion = await readSource("components/v3/motion.tsx");
  assert.match(motion, /const text = formatters\[format\]\(value\);/);
  assert.match(motion, /<span className=\{styles\.srOnly\}>\{text\}<\/span>\s*<span aria-hidden="true" className=\{styles\.sizer\}>/);
  assert.match(motion, /<span aria-hidden="true" ref=\{shownRef\}/);
  // Only hidden while waiting under full motion; reduced motion and no-JS see the final number.
  const css = await readSource("components/v3/motion.module.css");
  assert.match(css, /:root\[data-motion="full"\] \.number\[data-count="pending"\] > \[aria-hidden\]/);
});

test("staged heroes render their final state on the server and hide parts only under full motion", async () => {
  const motion = await readSource("components/v3/motion.tsx");
  assert.match(motion, /useState\(total\)/);
  const css = await readSource("components/v3/motion.module.css");
  assert.match(css, /:root\[data-motion="full"\] \[data-play="pending"\] \.anim/);
  assert.match(css, /:root\[data-motion="reduce"\]/);
});

test("animated parts move only by transform and opacity", async () => {
  for (const file of ["components/v3/motion.module.css", "components/v3/hero-flow.module.css", "components/v3/hero-guess.module.css", "components/v3/hero-waterfall.module.css"]) {
    const css = await readSource(file);
    for (const match of css.matchAll(/transition:\s*([^;]+);/g)) {
      const properties = match[1].split(",").map((part) => part.trim().split(/\s+/)[0]);
      for (const property of properties) {
        assert.ok(["opacity", "transform", "background-color", "color", "border-color", "box-shadow", "none"].includes(property), `${file}: ${property}`);
      }
    }
  }
});

/* ---------------- lesson heroes ---------------- */

test("lesson 5 guess: no score, no right or wrong, nothing stored, completion unchanged", async () => {
  const guess = await readSource("components/v3/hero-guess.tsx");
  assert.doesNotMatch(stripComments(guess), /localStorage|sessionStorage|score|correct|wrong|well done/i);
  assert.match(guess, /You guessed \$\{value\}/);
  assert.match(guess, /showMe: "Show me"/);
  const lesson = await readSource("components/v3/lesson-income.tsx");
  assert.match(lesson, /<GuessReveal/);
  assert.match(lesson, /perHundred=\{apple\.derivation\.displayPercent\}/);
  // The lesson still completes through its own practice check.
  const practice = await readSource("components/profit-margin-learning.tsx");
  assert.match(practice, /markExplored\(\["net-profit-margin"\]\)/);
});

test("lesson 7 waterfall uses the reviewed activity totals and the shared in/out wording", async () => {
  const cash = await readSource("components/v3/lesson-cash.tsx");
  assert.match(cash, /<CashWaterfall/);
  assert.match(cash, /operating: value\(chain\.cash\.activityEvidence\.operating\)/);
  assert.match(cash, /const inv = cashVerb\(investing\);/);
  // The total is named as the net of the three, and it is FinPath's calculation.
  assert.match(cash, /The net of the\s+three activities is <InlineNum kind="calculated">/);
  const fall = await readSource("components/v3/hero-waterfall.tsx");
  assert.match(fall, /net: "Net of the three"/);
});

test("lesson 2 names each company's fiscal year so different years aren't read as one period", async () => {
  const revenue = await readSource("components/v3/lesson-revenue.tsx");
  assert.match(revenue, /<YearsNote entries=\{data\.all\} \/>/);
  assert.match(revenue, /aren’t the same period/);
  assert.match(revenue, /<AnimatedNumber value=\{current\.latest\.value\} format="billions" \/>/);
});

test("home flow is drawn only when the statement matches the headline revenue exactly", async () => {
  const home = await readSource("components/v3/home.tsx");
  assert.match(home, /income\.lines\["total-net-sales"\] === apple\.latest\.value/);
  assert.doesNotMatch(home, /spent on/i);
});

/* ---------------- colour meaning ---------------- */

test("buttons are navy and never turn orange on hover or press", async () => {
  const css = await readSource("components/v3/v3.module.css");
  const hover = [...css.matchAll(/\.cta:(hover|active)[^{]*\{[^}]*\}/g)].map((match) => match[0]).join("\n");
  assert.ok(hover.length > 0);
  assert.doesNotMatch(hover, /orange/);
  assert.match(css, /\.tone_sky \{[^}]*var\(--paper\)/);
});

/* ---------------- formats ---------------- */

test("formats used by the heroes", () => {
  assert.equal(formatPerHundred(26.9), "$26.9");
  assert.equal(formatWholeDollars(40), "$40");
  assert.equal(formatSignedBillions(15_195_000_000), "+$15.2B");
  assert.match(formatSignedBillions(-120_686_000_000), /^[−-]\$120\.7B$/);
});
