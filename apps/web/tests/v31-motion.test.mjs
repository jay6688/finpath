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

test("theme, motion and the desk itself never touch learning progress", async () => {
  for (const file of [
    "lib/display-preferences.ts",
    "components/display-preferences.tsx",
    "components/display-menu.tsx",
    "components/paper/paper-stage.tsx",
    "components/paper/answer-gate.tsx",
    "components/home/paper-roll.tsx",
    "components/home/roll-scene.ts",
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
  // The cut and the leaving paper stay inside the slow step.
  const stage = await readSource("components/paper/paper-stage.tsx");
  assert.ok(Number(stage.match(/CUT_TIME = (\d+)/)[1]) <= 600);
  assert.ok(Number(stage.match(/LEAVE_TIME = (\d+)/)[1]) <= 600);
});

test("the dark theme gives every colour token that needs one a night value", async () => {
  const theme = await readSource("styles/theme.css");
  const dark = theme.match(/:root\[data-theme="dark"\] \{[^}]*\}/)?.[0] ?? "";
  for (const token of ["bone", "paper", "card", "ink", "ink-soft", "rule", "navy", "on-navy", "orange", "orange-text", "sky", "sky-deep", "sky-edge", "grey", "focus", "sheet", "slip", "note", "marker"]) {
    assert.match(dark, new RegExp(`--t-${token}:`), token);
  }
  assert.match(dark, /--t-bone: #12161e;/);
  // Text is soft light, not pure white.
  assert.doesNotMatch(dark, /--t-ink: #fff(fff)?;/i);
  assert.match(dark, /--trust:/);
  assert.match(dark, /--mat-dim: 42%;/);
});

/* ---------------- motion rules ---------------- */

test("figures never count up: the final value is the only one ever written", async () => {
  for (const file of ["components/paper/paper-stage.tsx", "components/paper/paper-lesson.tsx", "components/paper/rich.tsx"]) {
    assert.doesNotMatch(stripComments(await readSource(file)), /setInterval|\btween\(|countUp/, file);
  }
  // The desk is said in words too, and the paper itself is decoration.
  const lesson = await readSource("components/paper/paper-lesson.tsx");
  assert.match(lesson, /<ul className="sr-only" aria-label=\{`On the desk now, \$\{plan\.company\.name\}`\}>/);
  assert.match(lesson, /className=\{styles\.body\} aria-live="polite"/);
});

test("the server draws the first scene, and reduced motion turns every paper movement off", async () => {
  const stage = await readSource("components/paper/paper-stage.tsx");
  assert.match(stage, /const early = laid \? null : serverBoxes\(shown\.scene, asking\);/);
  assert.match(stage, /calm\(\) \|\| !size\) \{\s*show\(\);/);
  const css = await readSource("components/paper/paper.module.css");
  assert.match(css, /:root\[data-motion="reduce"\][^{]*\{[^}]*transition: none !important;\s*animation: none !important;/);
});

test("nothing on the desk or on Home loops for ever", async () => {
  for (const file of ["components/paper/paper.module.css", "components/paper/lesson.module.css", "components/home/home.module.css"]) {
    const loops = [...(await readSource(file)).matchAll(/animation:[^;]*infinite[^;]*;/g)].map((match) => match[0]);
    // The scissors' blades open and close only while the scissors are on the paper (0.6s).
    for (const loop of loops) assert.match(loop, /scissors-[ab]/, `${file}: ${loop}`);
  }
});

/* ---------------- lesson heroes ---------------- */

test("lesson 5 guess: no score, nothing stored, and the guess is told back in one neutral sentence", async () => {
  const [lesson, live] = await Promise.all([readSource("components/paper/paper-lesson.tsx"), readSource("lib/lesson-scenes/live.ts")]);
  assert.doesNotMatch(stripComments(`${lesson}${live}`), /localStorage|sessionStorage|score|well done/i);
  assert.match(lesson, /You guessed \$\$\{learner\.guess\}\./);
  assert.match(lesson, /text: "Just show me"/);
  assert.match(lesson, /useState<LearnerState>\(newLearner\)/);
  // The practice check still completes the lesson as well.
  assert.match(await readSource("components/profit-margin-learning.tsx"), /markExplored\(\["net-profit-margin"\]\)/);
});

test("lesson 7 uses the reviewed totals, ends at the reported change, and adds exchange rates only when the filing has them", async () => {
  const cash = await readSource("components/lessons/lesson-cash.tsx");
  for (const activity of ["operating", "investing", "financing", "reportedChange"]) assert.match(cash, new RegExp(`value\\(evidence\\.${activity}\\)`));
  assert.match(cash, /ev: "reported",\s*label: "= Change in cash"/);
  assert.match(cash, /const exchangeRates = chain\?\.exchangeRateEffect \? value\(chain\.exchangeRateEffect\) : null;/);
  assert.match(cash, /\(exchangeRates === null\s*\? \[\]/);
  // The drawing itself is checked against the filings in lesson-plans.test.mjs.
});

test("lesson 2 names each company's fiscal year so different years aren't read as one period", async () => {
  const revenue = await readSource("components/lessons/lesson-revenue.tsx");
  assert.match(revenue, /note: period\(entry\.latest\)/);
  assert.match(revenue, /aren’t the same period/);
});

test("Home's year is drawn only when the statement matches the headline revenue exactly", async () => {
  const home = await readSource("components/home/home.tsx");
  assert.match(home, /income\.lines\["total-net-sales"\] === apple\.latest\.value/);
  assert.match(home, /const year = matches \? rollYear\(income\) : null;/);
  assert.match(home, /FinPath won’t draw Apple’s year without it\./);
  assert.doesNotMatch(home, /spent on/i);
});

/* ---------------- colour meaning ---------------- */

test("buttons never turn orange: orange is the learner's own paper", async () => {
  for (const file of ["components/paper/lesson.module.css", "components/home/home.module.css"]) {
    const css = await readSource(file);
    const rules = [...css.matchAll(/\.(?:action|cta)[^{]*\{[^}]*\}/g)].map((match) => match[0]).join("\n");
    assert.ok(rules.length > 0, file);
    assert.doesNotMatch(rules, /orange|--t-note/, file);
  }
});

/* ---------------- formats ---------------- */

test("formats used by the heroes", () => {
  assert.equal(formatPerHundred(26.9), "$26.9");
  assert.equal(formatWholeDollars(40), "$40");
  assert.equal(formatSignedBillions(15_195_000_000), "+$15.2B");
  assert.match(formatSignedBillions(-120_686_000_000), /^[−-]\$120\.7B$/);
});

/* ---------------- V3.1 review round (phone fixes) ---------------- */

test("no animation library; three.js is pinned and only Home's own chunk loads it", async () => {
  const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
  assert.equal(pkg.dependencies?.motion, undefined);
  assert.equal(pkg.dependencies?.["framer-motion"], undefined);
  assert.equal(pkg.dependencies?.three, "0.180.0");
  const { readdir } = await import("node:fs/promises");
  const root = new URL("../src/", import.meta.url);
  const users = [];
  for (const name of await readdir(root, { recursive: true })) {
    if (!/\.tsx?$/.test(name) || name.endsWith(".d.ts")) continue;
    const source = stripComments(await readFile(new URL(name.replaceAll("\\", "/"), root), "utf8"));
    if (/from "three|import\("three/.test(source)) users.push(name.replaceAll("\\", "/"));
    if (/import (?!type)[^;]*from "[^"]*roll-scene"/.test(source)) assert.fail(`${name} loads the roll before it is needed`);
  }
  assert.deepEqual(users, ["components/home/roll-scene.ts"]);
  assert.match(await readSource("components/home/paper-roll.tsx"), /await import\("\.\/roll-scene"\)/);
});

test("Home's roll follows the scroll, and falls back to the flat strip when it can't run", async () => {
  const roll = stripComments(await readSource("components/home/paper-roll.tsx"));
  assert.match(roll, /if \(ended \|\| started \|\| calm\(\)/);
  // Both ways of failing say why in the console, then lay the strip flat.
  assert.match(roll, /onLost: \(\) => \{\s*console\.warn\([^;]+;\s*setLook\("flat"\);/);
  assert.match(roll, /catch \(reason\) \{\s*if \(ended\) return;\s*console\.warn\([^;]+;\s*setLook\("flat"\);/);
  assert.match(roll, /document\.readyState === "complete"/);
});

test("Start again and Back are quiet text buttons with a 44px target", async () => {
  const css = await readSource("components/paper/lesson.module.css");
  const quiet = css.match(/\.quiet \{[^}]*\}/)[0];
  assert.match(quiet, /min-height: 4[4-9]px/);
  assert.match(quiet, /border: 0/);
  assert.match(await readSource("components/paper/paper-lesson.tsx"), /text: "Start again", run: again/);
});

test("no desk, lesson or Home text is set under 13px", async () => {
  for (const file of ["paper/paper", "paper/lesson", "paper/below", "paper/practice", "home/home", "company/company", "lessons/checkup"]) {
    for (const [, size] of (await readSource(`components/${file}.module.css`)).matchAll(/font-size: ([\d.]+)px/g)) assert.ok(Number(size) >= 13, `${file}: ${size}px`);
  }
});

test("lesson 5 hides everything that gives the answer away until the cut or Just show me, but not without JavaScript", async () => {
  const gateCss = await readSource("components/paper/below.module.css");
  // Hidden only when the head script ran (JS on); no-JS visitors see the full server render.
  assert.match(gateCss, /:root\[data-motion\] \.gate\[data-answer="hidden"\] \.spoiler \{\s*display: none;/);
  const gate = stripComments(await readSource("components/paper/answer-gate.tsx"));
  assert.match(gate, /useState\(false\)/);
  assert.match(gate, /reveal\(index > 0\)/);
  assert.doesNotMatch(gate, /localStorage/);
  const income = await readSource("components/lessons/lesson-income.tsx");
  const margin = income.slice(income.indexOf("export function MarginLesson"));
  const spoiler = margin.slice(margin.indexOf("<Spoiler>"), margin.indexOf("</Spoiler>"));
  for (const hidden of ["How we got", "last year and other companies", "<Practice", "<MoreDetail>", "<StepsAsText"]) assert.ok(spoiler.includes(hidden), hidden);
  assert.doesNotMatch(margin.slice(0, margin.indexOf("<Spoiler>")), /perHundred\(/);
});

test("lesson 5's result starts hidden: its first scene has no kept piece", async () => {
  const plans = await readFile(new URL("./lesson-plans.test.mjs", import.meta.url), "utf8");
  assert.match(plans, /lesson 5 says nothing about the answer before the cut/);
  assert.match(await readSource("components/lessons/lesson-income.tsx"), /<GatedLesson/);
});

test("reported amounts that leave a total: ink outline, light neutral fill (never grey, never blue)", async () => {
  const theme = await readSource("styles/theme.css");
  assert.match(theme, /--t-out-fill: #f1f0ea;/);
  assert.match(theme, /--t-out-fill: #2b2f38;/);
  assert.match(theme, /--t-out-edge: var\(--t-navy\);/);
});

test("dark mode has no green outside the mats: --trust and the V2 jade tokens are night blues", async () => {
  const theme = await readSource("styles/theme.css");
  const dark = theme.slice(theme.indexOf(':root[data-theme="dark"]'));
  for (const [name, value] of [["--trust", "#b9c3d6"], ["--trust-dark", "#d3dae7"], ["--soft-jade", "#232b39"], ["--fp-v2-jade", "#b9c3d6"], ["--fp-v2-jade-soft", "#232b39"]]) {
    assert.match(dark, new RegExp(`${name}: ${value};`));
  }
  assert.doesNotMatch(dark, /#8fc7b5|#a6d4c4|#7fcab2|#17302c|#1a2e33/);
});

test("lesson 2 switches company in place: all three loaded up front, no page load on tap", async () => {
  const page = await readSource("app/learn/company-analysis/revenue/page.tsx");
  assert.match(page, /loadRevenueLesson\(\(await searchParams\)\.company, \{ allCompanies: true \}\)/);
  const growth = await readSource("app/learn/company-analysis/revenue-growth/page.tsx");
  assert.doesNotMatch(growth, /allCompanies/);
  const scope = stripComments(await readSource("components/paper/company-choice.tsx"));
  assert.match(scope, /event\.preventDefault\(\);\s*scope\.choose\(company, `\$\{href\}\?company=\$\{company\.slug\}`\);/);
  // Slow phones: the button and the desk answer on touch, the rest after a paint, the URL last.
  assert.match(scope, /event\.pointerType !== "mouse" && event\.isPrimary\) scope\?\.press\(company\)/);
  assert.match(scope, /onPointerCancel=\{\(\) => scope\?\.cancel\(\)\}/);
  assert.match(scope, /setShown\(company\);\s*frame\.current = requestAnimationFrame\([^]*setSelected\(company\);[^]*window\.history\.replaceState\(window\.history\.state, "", href\)/);
  assert.match(scope, /useEffect\(\(\) => clearPending, \[clearPending\]\)/);
  // Links stay real links (no-JS, new tab).
  assert.match(scope, /<Link\s+key=\{company\.ticker\}\s+href=\{`\$\{href\}\?company=\$\{company\.slug\}`\}/);
});
