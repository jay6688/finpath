import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  buildMarginPresentation,
  deriveNetProfitMargin,
  ProfitMarginDataError,
} from "../src/lib/profit-margin.ts";


const readSource = (relativePath) =>
  readFile(new URL(`../src/${relativePath}`, import.meta.url), "utf8");

const lineValues = [
  ["total-net-sales", "starting-line", 416_161_000_000],
  ["total-cost-of-sales", "deduction", 220_960_000_000],
  ["gross-margin", "subtotal", 195_201_000_000],
  ["total-operating-expenses", "deduction", 62_151_000_000],
  ["operating-income", "subtotal", 133_050_000_000],
  ["other-income-expense-net", "signed-adjustment", -321_000_000],
  ["income-before-income-taxes", "subtotal", 132_729_000_000],
  ["income-tax-provision", "deduction", 20_719_000_000],
  ["net-income", "final-total", 112_010_000_000],
];

function makeStatement() {
  return {
    fiscalYear: 2025,
    startDate: "2024-09-29",
    endDate: "2025-09-27",
    currency: "USD",
    form: "10-K",
    filedAt: "2025-10-31",
    accession: "0000320193-25-000079",
    sourceUrl:
      "https://www.sec.gov/Archives/edgar/data/320193/000032019325000079/0000320193-25-000079-index.htm",
    lines: lineValues.map(([id, role, value]) => ({
      id,
      role,
      value,
      taxonomyTag: `fixture-${id}`,
      taxonomyLabel: `Fixture ${id}`,
    })),
  };
}

test("derives Apple's FY2025 Net Profit Margin from Revenue and Net Income", () => {
  const result = deriveNetProfitMargin(makeStatement());

  assert.equal(result.revenue, 416_161_000_000);
  assert.equal(result.netIncome, 112_010_000_000);
  assert.ok(Math.abs(result.exactPercent - 26.915064121818238) < 1e-12);
  assert.equal(result.verificationPercent, 26.915);
  assert.equal(result.displayPercent, 26.9);
});

test("builds a reported-to-derived Margin presentation with exact ruler geometry", () => {
  const derivation = deriveNetProfitMargin(makeStatement());
  const presentation = buildMarginPresentation(derivation);

  assert.deepEqual(presentation.revenue, {
    amount: 416_161_000_000,
    evidenceAvailability: "available",
    kind: "reported",
    semanticRole: "reference-whole",
  });
  assert.deepEqual(presentation.netIncome, {
    amount: 112_010_000_000,
    evidenceAvailability: "available",
    kind: "reported",
    semanticRole: "measured-part",
  });
  assert.equal(presentation.ratio.kind, "derived");
  assert.equal(presentation.ratio.exactPercent, derivation.exactPercent);
  assert.equal(presentation.ratio.displayPercent, 26.9);
  assert.equal(presentation.normalizedPerHundred.kind, "derived-normalized");
  assert.equal(presentation.normalizedPerHundred.exactAmount, derivation.exactPercent);
  assert.equal(presentation.normalizedPerHundred.displayAmount, 26.9);
  assert.deepEqual(presentation.ruler, {
    domainMaximumPercent: 100,
    domainMinimumPercent: 0,
    geometryPercent: derivation.exactPercent,
    state: "supported",
  });
  assert.notEqual(presentation.ruler.geometryPercent, presentation.ratio.displayPercent);
  assert.equal(presentation.defaultAnchorId, "margin-relationship");
  assert.deepEqual(
    presentation.anchors.map((anchor) => anchor.id),
    ["revenue-reference", "net-income-part", "margin-relationship"],
  );
});

test("keeps negative and above-100 ratios derived but unsupported by the ruler", () => {
  const negativeStatement = makeStatement();
  negativeStatement.lines.at(-1).value = -1;
  const negative = buildMarginPresentation(
    deriveNetProfitMargin(negativeStatement),
  );

  assert.equal(negative.ratio.exactPercent, (-1 / 416_161_000_000) * 100);
  assert.deepEqual(negative.ruler, {
    domainMaximumPercent: 100,
    domainMinimumPercent: 0,
    geometryPercent: null,
    reason: "negative-margin",
    state: "unsupported",
  });

  const aboveReferenceStatement = makeStatement();
  aboveReferenceStatement.lines.at(-1).value = 416_161_000_001;
  const aboveReference = buildMarginPresentation(
    deriveNetProfitMargin(aboveReferenceStatement),
  );

  assert.ok(aboveReference.ratio.exactPercent > 100);
  assert.deepEqual(aboveReference.ruler, {
    domainMaximumPercent: 100,
    domainMinimumPercent: 0,
    geometryPercent: null,
    reason: "above-reference",
    state: "unsupported",
  });
});

test("rejects missing, duplicate, and invalid Revenue inputs", () => {
  const invalidStatements = [
    () => {
      const statement = makeStatement();
      statement.lines = statement.lines.filter((line) => line.id !== "net-income");
      return statement;
    },
    () => {
      const statement = makeStatement();
      statement.lines.push({ ...statement.lines[0] });
      return statement;
    },
    () => {
      const statement = makeStatement();
      statement.lines[0].value = 0;
      return statement;
    },
  ];

  for (const makeInvalidStatement of invalidStatements) {
    assert.throws(
      () => deriveNetProfitMargin(makeInvalidStatement()),
      ProfitMarginDataError,
    );
  }
});

test("reviewed content keeps reported facts, derived calculation, and limitations separate", async () => {
  const content = JSON.parse(
    await readSource("content/profit-margin-lessons/aapl-profit-margin-fy2025.json"),
  );
  const serialized = JSON.stringify(content);

  assert.equal(content.accession, "0000320193-25-000079");
  assert.match(content.formula.heading, /derived/i);
  assert.match(content.ruler.normalizedLabel, /Normalized Revenue reference/i);
  assert.match(content.ruler.remainingBoundary, /not one expense line/i);
  assert.match(content.ruler.anchors["revenue-reference"].meaning, /whole being compared/i);
  assert.match(content.ruler.anchors["net-income-part"].meaning, /part measured against Revenue/i);
  assert.match(content.ruler.anchors["margin-relationship"].meaning, /derives this percentage/i);
  assert.match(content.misconceptionBoundary, /Revenue fell/i);
  assert.match(content.misconceptionBoundary, /cash/i);
  assert.match(content.misconceptionBoundary, /reported by Apple/i);
  assert.match(content.terminology, /uses Net Income/i);
  assert.match(content.terminology, /not Apple’s ‘Gross margin’ dollar subtotal/i);
  assert.match(content.ratioBoundary, /does not mean.*cash/i);
  assert.match(content.limitation, /does not explain why the margin changed/i);
  assert.doesNotMatch(serialized, /416\.161|112\.010|26\.9/);
  assert.ok(content.sources.every((source) => new URL(source.url).protocol === "https:"));
});

test("the lesson presents the meaning immediately and preserves deliberate completion and evidence", async () => {
  const [component, ruler, evidenceComponent, page, content] = await Promise.all([
    readSource("components/profit-margin-learning.tsx"),
    readSource("components/revenue-ruler.tsx"),
    readSource("components/evidence-inspector.tsx"),
    readSource("app/learn/company-analysis/net-profit-margin/page.tsx"),
    readSource("content/profit-margin-lessons/aapl-profit-margin-fy2025.json").then(JSON.parse),
  ]);

  assert.doesNotMatch(component, /isRevealed|Reveal calculation|revealCalculation/);
  assert.match(component, /<RevenueRuler/);
  assert.match(component, /useState<MarginSemanticAnchor\["id"\]>/);
  assert.match(component, /setSelectedAnchorId/);
  assert.match(component, /setReviewedChoice\(null\)/);
  assert.match(component, /Check my reasoning/);
  assert.match(content.question.hint, /practice, not a score/i);
  assert.match(ruler, /role="img"/);
  assert.match(ruler, /aria-label=\{textualEquivalent\}/);
  assert.match(ruler, /aria-pressed=\{selected\}/);
  assert.match(ruler, /type="button"/);
  assert.match(ruler, /data-selected=\{selected\}/);
  assert.match(ruler, /presentation\.ruler\.geometryPercent/);
  assert.doesNotMatch(ruler, /displayPercent.*--margin-geometry|Math\.min|Math\.max|clamp\(/);
  assert.doesNotMatch(ruler, /role="progressbar"|type="range"|role="slider"/);
  assert.doesNotMatch(ruler, /markExplored/);
  assert.equal((component.match(/markExplored\(/g) ?? []).length, 1);
  assert.match(component, /<EvidenceInspector evidence=\{marginEvidence\}/);
  assert.match(evidenceComponent, /href=\{evidence\.filing\.sourceUrl\}/);
  assert.match(evidenceComponent, /Open SEC filing index/);
  assert.match(component, /aria-live="polite"/);
  assert.match(component, /role="status"/);
  assert.doesNotMatch(component, /SEC source connected/);
  // V3: the loader derives the margin; the lesson embeds the V2 body.
  const [data, v3Lesson] = await Promise.all([readSource("lib/v3-data.ts"), readSource("components/v3/lesson-income.tsx")]);
  assert.match(page, /<V3MarginLesson/);
  assert.match(data, /deriveNetProfitMargin\(statement\.statement\)/);
  assert.match(v3Lesson, /buildMarginPresentation\(apple\.derivation\)/);
  assert.match(v3Lesson, /conceptId="net-profit-margin"/);
  assert.doesNotMatch(`${component}\n${ruler}\n${JSON.stringify(content)}`, /BUY|SELL|Market Cap|P\/E|good score|bad score/i);
});

test("the Revenue Ruler styles exact measured geometry without a minimum fill", async () => {
  const styles = await readSource("components/revenue-ruler.module.css");
  const measuredShareRule = styles.match(/\.measuredShare\s*\{(?<rule>[^}]*)\}/s)?.groups?.rule;

  assert.ok(measuredShareRule);
  assert.match(styles, /width:\s*calc\(var\(--margin-geometry\) \* 1%\)/);
  assert.doesNotMatch(measuredShareRule, /min-width|min-inline-size/);
  assert.match(styles, /focus-visible/);
  assert.match(styles, /min-block-size:\s*var\(--fp-v2-touch\)/);
  assert.match(styles, /prefers-reduced-motion:\s*reduce/);
});
