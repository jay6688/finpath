import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const readSource = (relativePath) =>
  readFile(new URL(`../src/${relativePath}`, import.meta.url), "utf8");

test("Lesson 09 uses a reviewed common-scale balance comparison", async () => {
  const [page, component, styles, catalog, progress] = await Promise.all([
    readSource("app/learn/company-analysis/cash-and-debt/page.tsx"),
    readSource("components/cash-debt-learning.tsx"),
    readSource("components/cash-debt-learning.module.css"),
    readSource("lib/lesson-catalog.ts"),
    readSource("lib/learning-progress.ts"),
  ]);

  const [loaderV3, lessonV3] = await Promise.all([
    readSource("lib/v3-data-b.ts"),
    readSource("components/lessons/lesson-position.tsx"),
  ]);
  assert.match(page, /<CashDebtLesson data=/);
  assert.match(page, /"cashDebt"/);
  assert.match(loaderV3, /company\.capabilities\[capability\]/);
  assert.match(page, /searchParams/);
  assert.match(lessonV3, /<CompanySwitch companies=\{data\.companies\} selected=\{data\.selected\} href=\{getLesson\("cash-and-debt"\)\.href\}/);
  assert.match(loaderV3, /buildCashDebtPresentation/);
  assert.match(lessonV3, /<CashDebtLearning[^>]*presentation=\{entry\.cashDebt\}/);
  assert.match(component, /How can a company have cash and debt at the same time/);
  assert.match(component, /Cash and cash equivalents/);
  assert.match(component, /Borrowings are not Total Liabilities/);
  assert.match(component, /FinPath simple borrowings/);
  assert.match(component, /excludes lease obligations/);
  assert.match(component, /--position-magnitude/);
  assert.match(styles, /width:\s*calc\(var\(--position-magnitude\) \* 1%\)/);
  assert.doesNotMatch(styles, /min-inline-size|width:\s*(?:min|max|clamp)\(/);
  assert.doesNotMatch(component, /visibleStage|cash-continue/);
  assert.match(component, /markExplored\(\["cash-and-debt"\]\)/);
  assert.match(component, /EvidenceInspector/);
  assert.match(catalog, /number: 9/);
  assert.match(progress, /cash-and-debt/);
  // Lesson order: Cash & Debt follows the Balance Sheet.
  assert.match(catalog, /id: "balance-sheet"[^]*?id: "cash-and-debt"/);
  assert.doesNotMatch(`${page}${component}`, /35934000000|98657000000|40294000000|44762000000/);
});

test("Lesson 09 keeps reported, derived and no-judgement boundaries explicit", async () => {
  const [component, balanceLearning, evidence] = await Promise.all([
    readSource("components/cash-debt-learning.tsx"),
    readSource("lib/balance-sheet-learning.ts"),
    readSource("lib/evidence.ts"),
  ]);

  assert.match(component, /Company-reported borrowing components/);
  assert.match(component, /FinPath calculated from the balance sheet/);
  assert.match(component, /Debt is not automatically distress/);
  assert.match(component, /Cash does not automatically imply strength/);
  assert.match(component, /does not provide an investment verdict/);
  assert.match(component, /only cash and cash equivalents are counted\./);
  assert.doesNotMatch(component, /no supplemental financial-asset line selected/);
  assert.match(balanceLearning, /not a company-reported Total Debt line/);
  assert.match(balanceLearning, /Debt definitions can vary/);
  assert.match(evidence, /"simple-borrowings"/);
  assert.doesNotMatch(component, /Net Debt|current ratio|debt-to-equity|high debt is bad|low debt is good/i);
});

test("Cash & Debt shows securities and their total in the default comparison", async () => {
  const component = await readSource("components/cash-debt-learning.tsx");
  const figure = component.slice(
    component.indexOf("<figure"),
    component.indexOf("</figure>"),
  );
  const details = component.slice(
    component.indexOf("<details"),
    component.indexOf("</details>"),
  );

  // Visible by default: the securities rows, the derived total and the
  // non-current caveat all sit in the always-rendered figure, not in <details>.
  assert.match(figure, /presentation\.securityPositions\.map/);
  assert.match(figure, /data-total="cash-and-securities"/);
  assert.match(figure, /data-position=\{cashAndSecurities\.kind\}/);
  assert.match(figure, /data-position=\{security\.kind\}/);
  assert.match(figure, /classifies as non-current/);
  assert.match(figure, /nonCurrentBasis/);
  assert.doesNotMatch(figure, /expect to turn|available right now/);
  assert.match(figure, /cashAndSecurities\?\.includesNoncurrent/);
  assert.match(figure, /only cash and cash equivalents are counted\./);
  assert.doesNotMatch(details, /securityPositions|supplementalFinancialAssets/);
  assert.match(details, /Borrowings are not Total Liabilities/);

  // Each reported line keeps source inspection, and the total keeps its trail.
  assert.match(component, /evidence\.supplementalFinancialAssets\.find\(/);
  assert.match(component, /evidence=\{selectedSecurity\.evidence\}/);
  assert.match(component, /evidence=\{evidence\.cashAndSecurities\}/);
  assert.match(component, /evidence=\{evidence\.cashAndCashEquivalents\}/);
  assert.doesNotMatch(component, /132420000000|18763000000|77723000000|55908000000/);
});

test("Cash & Debt inspection cannot write progress and completion stays submission-only", async () => {
  const component = await readSource("components/cash-debt-learning.tsx");

  assert.match(component, /function review[\s\S]*markExplored\(\["cash-and-debt"\]\)/);
  assert.match(component, /onClick=\{\(\) => setSelectedPosition/);
  assert.doesNotMatch(component, /onClick=\{\(\) =>[^}]*markExplored/);
  assert.match(component, /name="cash-debt-coexistence"/);
  assert.match(component, /EvidenceInspector/);
});

test("Explore adds a restrained company-preserving Cash & Debt path", async () => {
  const explore = await readSource("components/company/company.tsx");

  assert.match(explore, /label="Cash and cash equivalents"/);
  assert.match(explore, /label="Borrowings"/);
  assert.match(explore, /\["Cash and borrowings", `\/learn\/company-analysis\/cash-and-debt\$\{q\}`, can\.cashDebt\]/);
});

test("Explore position reuses the Cash & Debt presentation for securities", async () => {
  const explore = await readSource("components/company/company.tsx");
  const loader = await readSource("lib/v3-explore.ts");

  // One source of arithmetic: the shared presentation (loaded by loadPosition), not sums here.
  assert.match(loader, /can\.balanceSheet \? loadPosition\(company\)/);
  assert.doesNotMatch(explore, /\.reduce\(/);
  assert.match(explore, /pos\.cashDebt\.securityPositions\.map/);
  assert.match(explore, /pos\.cashDebt\.cashAndSecuritiesPosition/);
  // Reported vs calculated stay visibly distinct.
  assert.match(explore, /kind="calculated"\s+label="Cash \+ securities"/);
  assert.match(explore, /kind="calculated"\s+label="Borrowings"/);
  // Maturity wording from the filing, Walmart's cash-only note, never a liquidity claim.
  assert.match(explore, /basis \? "matures in more than a year" : "non-current"/);
  assert.match(explore, /nonCurrentSecuritiesBasis\(company\.ticker\)/);
  assert.doesNotMatch(explore, /expect(?:ed)? to turn|available right now/);
  assert.match(explore, /"no-reviewed-securities"[\s\S]*only cash is counted/);
  assert.doesNotMatch(explore, /132420000000|132\.420|76843000000|76\.843|\$0\.000B/);
});

test("Cash & Debt lesson shows an unavailable total instead of a cash-only claim", async () => {
  const component = await readSource("components/cash-debt-learning.tsx");

  assert.match(component, /"unavailable-unclassified-line"[\s\S]*\{cashAndSecuritiesLabel\} unavailable/);
  assert.match(component, /presentation\.unclassifiedPositions\.map/);
  // Security evidence is matched by id, not by array position.
  assert.match(component, /line\.metric\.id === selectedSecurityPosition\?\.id/);
  assert.doesNotMatch(component, /supplementalFinancialAssets\[securityIndex\]/);
});
