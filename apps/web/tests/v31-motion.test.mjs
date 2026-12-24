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
  assert.match(fall, /exchangeRates \? "Net of all four" : "Net of the three"/);
  // The exchange-rate bar exists only when the filing has that line.
  assert.match(fall, /values\.exchangeRates === null \? \[\] : \[\{ key: "exchangeRates"/);
});

test("lesson 2 names each company's fiscal year so different years aren't read as one period", async () => {
  const revenue = await readSource("components/v3/lesson-revenue.tsx");
  assert.match(revenue, /<YearsNote entries=\{data\.all\} \/>/);
  assert.match(revenue, /aren’t the same period/);
  const scope = await readSource("components/v3/company-scope.tsx");
  assert.match(scope, /<AnimatedNumber value=\{entry\.value\} format="billions" \/>/);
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

/* ---------------- V3.1 review round (phone fixes) ---------------- */

test("no animation library: numbers move with FinPath's own requestAnimationFrame tween", async () => {
  const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
  assert.equal(pkg.dependencies?.motion, undefined);
  assert.equal(pkg.dependencies?.["framer-motion"], undefined);
  const motion = stripComments(await readSource("components/v3/motion.tsx"));
  assert.doesNotMatch(motion, /from "motion"|from "framer-motion"/);
  assert.match(motion, /export function tween\(/);
  assert.match(motion, /requestAnimationFrame\(step\)/);
  assert.match(motion, /cancelAnimationFrame\(frame\)/);
  // A change of company morphs within the base step (300ms); the first count-up keeps the slow step.
  assert.match(motion, /morph \? motionMs\.base : motionMs\.slow/);
  // Screen readers still get only the final value; reduced motion shows it at once.
  assert.match(motion, /<span className=\{styles\.srOnly\}>\{text\}<\/span>/);
});

test("phone autoplay: a hero waits until it is properly on screen, and hydration never marks it finished", async () => {
  const motion = stripComments(await readSource("components/v3/motion.tsx"));
  assert.match(motion, /entry\.intersectionRatio >= 0\.6/);
  // The server value of useReducedMotion (true) must not finish a stage before the reader scrolls to it.
  assert.match(motion, /const motionIsReduced = \(\) => document\.documentElement\.getAttribute\("data-motion"\) !== "full"/);
  assert.match(motion, /if \(!reduced \|\| !motionIsReduced\(\)\) return;/);
  assert.match(motion, /if \(!motionIsReduced\(\)\) return;/);
  const css = await readSource("components/v3/motion.module.css");
  assert.match(css, /\.frame \{[^}]*-webkit-tap-highlight-color: transparent/);
  assert.match(css, /\.frame:focus:not\(:focus-visible\) \{\s*outline: none;/);
});

test("Replay is a quiet text button with a 44px target; on phones it goes back to step 1", async () => {
  const css = await readSource("components/v3/motion.module.css");
  const replay = css.match(/\.replay \{[^}]*\}/)[0];
  assert.match(replay, /min-block-size: 2\.75rem/);
  assert.match(replay, /min-inline-size: 2\.75rem/);
  assert.match(replay, /border: 0/);
  assert.match(replay, /background: none/);
  const motion = stripComments(await readSource("components/v3/motion.tsx"));
  assert.match(motion, /onClick=\{\(\) => stage\.replay\(!\(stepwise && isPhone\(\)\)\)\}/);
  assert.match(motion, /<ReplayButton stage=\{stage\} stepwise \/>/);
  // Lesson 5 has "Change my guess" instead.
  const guess = stripComments(await readSource("components/v3/hero-guess.tsx"));
  assert.doesNotMatch(guess, /ReplayButton/);
  assert.match(guess, /copy\.again/);
});

test("home phone flow: three steps of two or three columns, text at least 13px, matching three step texts", async () => {
  const flow = stripComments(await readSource("components/v3/hero-flow.tsx"));
  assert.match(flow, /const phoneStage = useStage\(3, \{ autoplay: false \}\)/);
  assert.match(flow, /const stage = useStage\(2, \{ autoplay: false \}\)/); // desktop unchanged
  assert.match(flow, /panel\.columns\.length === 2 \? \[0, 52\] : \[0, 35, 70\]/);
  const css = await readSource("components/v3/hero-flow.module.css");
  assert.match(css, /\.phoneLabel \{[^}]*font-size: 0\.8125rem/);
  assert.match(css, /\.phoneLegend \{[^}]*font-size: 0\.8125rem/);
  assert.match(css, /@media \(min-width: 64rem\) \{\s*\.phoneOnly \{\s*display: none;/);
  const home = stripComments(await readSource("components/v3/home.tsx"));
  assert.match(home, /phoneSteps=\{phoneFlowSteps\(flow, income\.statement\.statement\.fiscalYear\)\}/);
  for (const key of ["phone-step-1", "phone-step-2", "phone-step-3"]) assert.match(home, new RegExp(`<Fragment key="${key}">`));
});

test("lesson 5 hides everything that gives the answer away until Reveal or Show me, but not without JavaScript", async () => {
  const gateCss = await readSource("components/v3/answer-gate.module.css");
  // Hidden only when the head script ran (JS on); no-JS visitors see the full server render.
  assert.match(gateCss, /:root\[data-motion\] \.gate\[data-answer="hidden"\] \.spoiler \{\s*display: none;/);
  const gate = stripComments(await readSource("components/v3/answer-gate.tsx"));
  assert.match(gate, /useState\(false\)/);
  assert.doesNotMatch(gate, /useReducedMotion|localStorage/);
  const guess = stripComments(await readSource("components/v3/hero-guess.tsx"));
  assert.match(guess, /gate\?\.reveal\(\);/);
  const income = await readSource("components/v3/lesson-income.tsx");
  const margin = income.slice(income.indexOf("export function V3MarginLesson"));
  const spoiler = margin.slice(margin.indexOf("<Spoiler>"), margin.indexOf("</Spoiler>"));
  for (const hidden of ["How we got", "Last year, and other companies", "<WorkItThrough", "<SayLine"]) assert.ok(spoiler.includes(hidden), hidden);
  assert.match(margin, /<Spoiler>\s*<ProfitMarginLearning[^>]*part="detail"/);
  // Completion stays with the lesson's own practice check.
  const practice = await readSource("components/profit-margin-learning.tsx");
  assert.match(practice, /markExplored\(\["net-profit-margin"\]\)/);
});

test("lesson 5 result line: the · travels with the answer, never alone at a line end", async () => {
  const guess = stripComments(await readSource("components/v3/hero-guess.tsx"));
  assert.match(guess, /<span className=\{styles\.tail\}>\s*\{revealed === "guess" \? \(\s*<span className=\{styles\.dot\}/);
  const css = await readSource("components/v3/hero-guess.module.css");
  assert.match(css, /\.tail \{[^}]*display: inline-flex/);
});

test("reported amounts that leave a total: navy outline, light neutral fill (never grey, never sky)", async () => {
  const theme = await readSource("styles/theme.css");
  assert.match(theme, /--t-out-fill: #f1e9dc;/);
  assert.match(theme, /--t-out-fill: #2e2a2c;/);
  for (const file of ["hero-flow.module.css", "hero-waterfall.module.css"]) {
    const css = await readSource(`components/v3/${file}`);
    const out = css.match(file.startsWith("hero-flow") ? /\.nodeOut \{[^}]*\}/ : /\.outflow \{[^}]*\}/)[0];
    assert.match(out, /fill: var\(--t-out-fill\)/);
    assert.match(out, /stroke: var\(--t-out-edge\)/);
    assert.doesNotMatch(out, /--t-grey|--t-sky/);
  }
});

test("dark mode has no green: --trust and the V2 jade tokens are night blues", async () => {
  const theme = await readSource("styles/theme.css");
  const dark = theme.slice(theme.indexOf(':root[data-theme="dark"]'));
  for (const [name, value] of [["--trust", "#aab6dc"], ["--trust-dark", "#c5cee9"], ["--soft-jade", "#1e2850"], ["--fp-v2-jade", "#aab6dc"], ["--fp-v2-jade-soft", "#1e2850"]]) {
    assert.match(dark, new RegExp(`${name}: ${value};`));
  }
  assert.doesNotMatch(dark, /#8fc7b5|#a6d4c4|#7fcab2|#17302c|#1a2e33/);
});

test("lesson 2 switches company in place: all three loaded up front, no page load on tap", async () => {
  const page = await readSource("app/learn/company-analysis/revenue/page.tsx");
  assert.match(page, /loadRevenueLesson\(\(await searchParams\)\.company, \{ allCompanies: true \}\)/);
  const growth = await readSource("app/learn/company-analysis/revenue-growth/page.tsx");
  assert.doesNotMatch(growth, /allCompanies/);
  const scope = stripComments(await readSource("components/v3/company-scope.tsx"));
  assert.match(scope, /event\.preventDefault\(\);\s*choose\(company, hrefs\[company\.slug\]\);/);
  // Slow phones: the button and number answer on touch, the rest after a paint, the URL last.
  assert.match(scope, /event\.pointerType !== "mouse" && event\.isPrimary\) press\(company\)/);
  assert.match(scope, /onPointerCancel=\{cancel\}/);
  assert.match(scope, /setShown\(company\);\s*frame\.current = requestAnimationFrame\([^]*setSelected\(company\);[^]*window\.history\.replaceState\(window\.history\.state, "", href\)/);
  assert.match(scope, /useEffect\(\(\) => clearPending, \[clearPending\]\)/);
  // Links stay real links (no-JS, new tab).
  assert.match(scope, /<Link\s+key=\{company\.ticker\}\s+href=\{hrefs\[company\.slug\]\}/);
});
