import type {
  BalanceSheetLineId,
  CompanyBalanceSheet,
  ReportedBalanceSheetLine,
} from "./api.ts";
import {
  buildReportedEvidence,
  EvidenceDataError,
  type DerivedEvidence,
  type ReportedEvidence,
} from "./evidence.ts";

type BalanceSheetStatement = CompanyBalanceSheet["statement"];

// Exported only so tests can simulate a future reviewed profile; app code must
// treat it as read-only.
export const reviewedIdentities = new Map<
  string,
  {
    cik: string;
    fiscalYear: number;
    asOfDate: string;
    filedAt: string;
    supplementalIds: BalanceSheetLineId[];
    borrowingIds: BalanceSheetLineId[];
  }
>([
  [
    "0000320193-25-000079",
    {
      cik: "0000320193", fiscalYear: 2025, asOfDate: "2025-09-27", filedAt: "2025-10-31",
      supplementalIds: ["current-marketable-securities", "noncurrent-marketable-securities"],
      borrowingIds: ["commercial-paper", "current-term-debt", "noncurrent-term-debt"],
    },
  ],
  [
    "0000320193-26-000026",
    {
      cik: "0000320193", fiscalYear: 2026, asOfDate: "2026-09-26", filedAt: "2026-11-03",
      supplementalIds: ["current-marketable-securities", "noncurrent-marketable-securities"],
      borrowingIds: ["commercial-paper", "current-term-debt", "noncurrent-term-debt"],
    },
  ],
  [
    "0001193125-26-323660",
    {
      cik: "0000789019", fiscalYear: 2026, asOfDate: "2026-06-30", filedAt: "2026-07-29",
      supplementalIds: ["short-term-investments"],
      borrowingIds: ["current-portion-long-term-debt", "long-term-debt"],
    },
  ],
  [
    "0000104169-26-000055",
    {
      cik: "0000104169", fiscalYear: 2026, asOfDate: "2026-01-31", filedAt: "2026-03-13",
      supplementalIds: [],
      borrowingIds: ["short-term-borrowings", "long-term-debt-due-within-one-year", "long-term-debt"],
    },
  ],
] as const);

const expectedLiabilityComponentIds = new Set<BalanceSheetLineId>([
  "current-liabilities",
  "long-term-debt",
  "long-term-operating-lease-obligations",
  "long-term-finance-lease-obligations",
  "deferred-income-taxes-and-other",
]);

export const cashAndSecuritiesLabel = "FinPath cash and securities total";

export type BalanceSheetEvidence = {
  assets: ReportedEvidence;
  liabilities: ReportedEvidence | DerivedEvidence;
  otherClaims: ReportedEvidence[];
  equity: ReportedEvidence;
  cashAndCashEquivalents: ReportedEvidence;
  supplementalFinancialAssets: ReportedEvidence[];
  cashAndSecurities: DerivedEvidence | null;
  simpleBorrowings: DerivedEvidence;
};

export type BalanceSheetPresentationLine = {
  id: string;
  amount: number;
  sourceStatus: "reported" | "finpath-derived";
  sharePercent: number;
};

export type BalanceSheetPresentation = {
  asOfDate: string;
  assets: BalanceSheetPresentationLine;
  claims: BalanceSheetPresentationLine[];
  claimsTotal: number;
  scale: {
    kind: "assets-reference";
    referenceAmount: number;
  };
};

// Only these reviewed supplemental lines are marketable securities or
// short-term investments. Each one carries the company's own current or
// non-current Balance Sheet classification.
const securityHorizons = new Map<BalanceSheetLineId, "current" | "non-current">([
  ["current-marketable-securities", "current"],
  ["short-term-investments", "current"],
  ["noncurrent-marketable-securities", "non-current"],
]);

// Why a company calls securities non-current, only where its own filing says
// so. Apple FY2026 10-K, page 41 (same words as FY2025): it "classifies marketable debt securities as
// either current or non-current based on each instrument's underlying
// maturity." Classification describes maturity, not whether the securities
// could be sold sooner, so FinPath does not turn it into a liquidity claim.
const reviewedNonCurrentBasis: Partial<Record<string, string>> = {
  AAPL: "they mature in more than a year",
};

/** The reviewed reason a company classifies securities as non-current, or null. */
export function nonCurrentSecuritiesBasis(ticker: string): string | null {
  return reviewedNonCurrentBasis[ticker.toUpperCase()] ?? null;
}

/** "Non-current: they mature in more than a year." or a neutral fallback. */
export function describeNonCurrentSecurities(ticker: string): string {
  const basis = nonCurrentSecuritiesBasis(ticker);
  return basis
    ? `Non-current: ${basis}.`
    : "Non-current: the company classifies these as long-term on its Balance Sheet.";
}

export type CashDebtSecurityPosition = {
  kind: "reported-balance-sheet-position";
  id: BalanceSheetLineId;
  label: string;
  horizon: "current" | "non-current";
  amount: number;
  magnitudePercent: number;
};

// A supplemental financial-asset line that is not one of the reviewed
// securities ids. It stays visible as a reported fact, but FinPath does not add
// it to the cash and securities total.
export type CashDebtUnclassifiedPosition = {
  kind: "reported-balance-sheet-position";
  id: BalanceSheetLineId;
  label: string;
  amount: number;
  magnitudePercent: number;
};

// "calculated": cash plus every reviewed securities line.
// "no-reviewed-securities": the profile selects no supplemental line, so only
//   cash and cash equivalents are counted.
// "unavailable-unclassified-line": a supplemental line is not a recognised
//   securities line, so the total is withheld rather than guessed.
export type CashAndSecuritiesStatus =
  | "calculated"
  | "no-reviewed-securities"
  | "unavailable-unclassified-line";

export type SupplementalFinancialAssetClassification = {
  securities: { line: ReportedBalanceSheetLine; horizon: "current" | "non-current" }[];
  unclassified: ReportedBalanceSheetLine[];
  status: CashAndSecuritiesStatus;
};

export type CashDebtPresentation = {
  asOfDate: string;
  cashPosition: {
    kind: "reported-balance-sheet-position";
    label: string;
    amount: number;
    magnitudePercent: number;
  };
  securityPositions: CashDebtSecurityPosition[];
  unclassifiedPositions: CashDebtUnclassifiedPosition[];
  cashAndSecuritiesStatus: CashAndSecuritiesStatus;
  // Null unless the status is "calculated". FinPath never shows a zero-value
  // or partial total in its place.
  cashAndSecuritiesPosition: {
    kind: "finpath-derived-balance-sheet-position";
    label: typeof cashAndSecuritiesLabel;
    amount: number;
    magnitudePercent: number;
    componentIds: BalanceSheetLineId[];
    includesNoncurrent: boolean;
  } | null;
  borrowingPosition: {
    kind: "finpath-derived-balance-sheet-position";
    label: string;
    amount: number;
    magnitudePercent: number;
    componentIds: BalanceSheetLineId[];
  };
  scale: {
    kind: "shared-absolute-balance-scale";
    referenceAmount: number;
  };
};

export function validateBalanceSheetForLesson(
  statement: BalanceSheetStatement,
  company: CompanyBalanceSheet["company"],
): void {
  const identity = reviewedIdentities.get(statement.accession);
  if (
    !identity ||
    company.cik !== identity.cik ||
    statement.fiscalYear !== identity.fiscalYear ||
    statement.asOfDate !== identity.asOfDate ||
    statement.filedAt !== identity.filedAt ||
    statement.form !== "10-K" ||
    statement.currency !== "USD" ||
    !safeSecFilingIndexUrl(statement.sourceUrl, statement.accession, company.cik)
  ) {
    throw new EvidenceDataError(
      "Balance Sheet lesson data does not match a reviewed annual filing.",
    );
  }

  const reportedLines = [
    statement.assets,
    ...statement.otherClaims,
    statement.equity,
    statement.cashAndCashEquivalents,
    ...statement.supplementalFinancialAssets,
    ...statement.simpleBorrowings.inputs,
    ...(statement.liabilities.evidenceKind === "reported"
      ? [statement.liabilities]
      : statement.liabilities.inputs),
  ];
  for (const line of reportedLines) validateReportedLine(line);

  if (
    statement.assets.id !== "total-assets" ||
    statement.liabilities.id !== "total-liabilities" ||
    statement.equity.id !== "shareholders-equity" ||
    statement.cashAndCashEquivalents.id !== "cash-and-cash-equivalents" ||
    statement.assets.role !== "assets" ||
    statement.liabilities.role !== "liabilities" ||
    statement.equity.role !== "equity" ||
    statement.cashAndCashEquivalents.role !== "supporting-fact" ||
    statement.otherClaims.some((line) => line.role !== "other-claim")
  ) {
    throw new EvidenceDataError("Balance Sheet lines use an invalid semantic role.");
  }

  const supplementalIds = statement.supplementalFinancialAssets.map((line) => line.id);
  const borrowingIds = statement.simpleBorrowings.inputs.map((line) => line.id);
  const borrowingTotal = statement.simpleBorrowings.inputs.reduce(
    (sum, line) => sum + line.value,
    0,
  );
  if (
    statement.supplementalFinancialAssets.some(
      (line) => line.role !== "supplemental-financial-asset",
    ) ||
    statement.simpleBorrowings.evidenceKind !== "derived" ||
    statement.simpleBorrowings.id !== "simple-borrowings" ||
    statement.simpleBorrowings.label !== "FinPath simple borrowings" ||
    statement.simpleBorrowings.definition !==
      "The sum of the reviewed borrowing lines used in this lesson." ||
    statement.simpleBorrowings.formula !==
      statement.simpleBorrowings.inputs.map((line) => line.reportedLabel).join(" + ") ||
    statement.simpleBorrowings.inputs.length === 0 ||
    statement.simpleBorrowings.inputs.some(
      (line) => line.role !== "borrowing-component",
    ) ||
    new Set(supplementalIds).size !== supplementalIds.length ||
    new Set(borrowingIds).size !== borrowingIds.length ||
    supplementalIds.join("|") !== identity.supplementalIds.join("|") ||
    borrowingIds.join("|") !== identity.borrowingIds.join("|") ||
    borrowingTotal !== statement.simpleBorrowings.value
  ) {
    throw new EvidenceDataError(
      "Cash & Debt evidence does not match the complete reviewed profile.",
    );
  }

  if (statement.liabilities.evidenceKind === "derived") {
    const ids = new Set(statement.liabilities.inputs.map((line) => line.id));
    const inputSum = statement.liabilities.inputs.reduce(
      (sum, line) => sum + line.value,
      0,
    );
    if (
      statement.liabilities.inputs.length !== expectedLiabilityComponentIds.size ||
      ids.size !== expectedLiabilityComponentIds.size ||
      [...expectedLiabilityComponentIds].some((id) => !ids.has(id)) ||
      inputSum !== statement.liabilities.value
    ) {
      throw new EvidenceDataError(
        "Derived Liabilities must equal the complete reviewed set of reported inputs.",
      );
    }
  }

  const claims = statement.otherClaims.reduce((sum, line) => sum + line.value, 0);
  if (
    statement.assets.value !==
    statement.liabilities.value + claims + statement.equity.value
  ) {
    throw new EvidenceDataError("The Balance Sheet does not reconcile exactly.");
  }
}

export function buildBalanceSheetEvidence(
  response: CompanyBalanceSheet,
): BalanceSheetEvidence {
  validateBalanceSheetForLesson(response.statement, response.company);
  const { company, dataStatus, statement } = response;

  const reported = (
    line: ReportedBalanceSheetLine,
    label: string,
  ): ReportedEvidence =>
    buildReportedEvidence({
      metric: { id: line.id, label },
      company,
      currency: statement.currency,
      fact: {
        fiscalYear: statement.fiscalYear,
        asOfDate: statement.asOfDate,
        value: line.value,
        form: statement.form,
        filedAt: statement.filedAt,
        accession: statement.accession,
        sourceUrl: statement.sourceUrl,
        taxonomyTag: line.taxonomyTag,
      },
      dataStatus,
    });

  const liabilities =
    statement.liabilities.evidenceKind === "reported"
      ? reported(statement.liabilities, "Liabilities")
      : buildDerivedLiabilities(response, reported);

  return {
    assets: reported(statement.assets, "Assets"),
    liabilities,
    otherClaims: statement.otherClaims.map((line) =>
      reported(line, line.reportedLabel),
    ),
    equity: reported(statement.equity, "Shareholders' Equity"),
    cashAndCashEquivalents: reported(
      statement.cashAndCashEquivalents,
      "Cash and cash equivalents",
    ),
    supplementalFinancialAssets: statement.supplementalFinancialAssets.map((line) =>
      reported(line, line.reportedLabel),
    ),
    cashAndSecurities: buildCashAndSecuritiesEvidence(response, reported),
    simpleBorrowings: buildSimpleBorrowingsEvidence(response, reported),
  };
}

export function buildBalanceSheetPresentation(
  response: CompanyBalanceSheet,
): BalanceSheetPresentation {
  validateBalanceSheetForLesson(response.statement, response.company);
  const { statement } = response;
  const referenceAmount = statement.assets.value;
  if (referenceAmount <= 0) {
    throw new EvidenceDataError(
      "Balance Sheet presentation requires a positive Assets reference.",
    );
  }

  const claims: BalanceSheetPresentationLine[] = [
    {
      id: "liabilities",
      amount: statement.liabilities.value,
      sourceStatus:
        statement.liabilities.evidenceKind === "reported"
          ? "reported"
          : "finpath-derived",
      sharePercent: (statement.liabilities.value / referenceAmount) * 100,
    },
    ...statement.otherClaims.map((line) => ({
      id: line.id,
      amount: line.value,
      sourceStatus: "reported" as const,
      sharePercent: (line.value / referenceAmount) * 100,
    })),
    {
      id: "equity",
      amount: statement.equity.value,
      sourceStatus: "reported",
      sharePercent: (statement.equity.value / referenceAmount) * 100,
    },
  ];
  const claimsTotal = claims.reduce((sum, line) => sum + line.amount, 0);
  if (claimsTotal !== referenceAmount) {
    throw new EvidenceDataError(
      "Balance Sheet presentation requires an exact accounting identity.",
    );
  }

  return {
    asOfDate: statement.asOfDate,
    assets: {
      id: "assets",
      amount: referenceAmount,
      sourceStatus: "reported",
      sharePercent: 100,
    },
    claims,
    claimsTotal,
    scale: {
      kind: "assets-reference",
      referenceAmount,
    },
  };
}

export function buildCashDebtPresentation(
  response: CompanyBalanceSheet,
): CashDebtPresentation {
  validateBalanceSheetForLesson(response.statement, response.company);
  const { statement } = response;
  const cashAmount = statement.cashAndCashEquivalents.value;
  const { securities, unclassified, status } = classifySupplementalFinancialAssets(
    statement.supplementalFinancialAssets,
  );
  const cashAndSecuritiesAmount =
    status === "calculated"
      ? securities.reduce((sum, { line }) => sum + line.value, cashAmount)
      : null;
  const borrowingAmount = statement.simpleBorrowings.value;
  const referenceAmount = Math.max(
    cashAmount,
    ...securities.map(({ line }) => line.value),
    ...unclassified.map((line) => line.value),
    cashAndSecuritiesAmount ?? 0,
    borrowingAmount,
  );
  if (referenceAmount <= 0) {
    throw new EvidenceDataError(
      "Cash & Debt presentation requires a positive shared balance scale.",
    );
  }

  return {
    asOfDate: statement.asOfDate,
    cashPosition: {
      kind: "reported-balance-sheet-position",
      label: statement.cashAndCashEquivalents.reportedLabel,
      amount: cashAmount,
      magnitudePercent: (cashAmount / referenceAmount) * 100,
    },
    securityPositions: securities.map(({ line, horizon }) => ({
      kind: "reported-balance-sheet-position",
      id: line.id,
      label: line.reportedLabel,
      horizon,
      amount: line.value,
      magnitudePercent: (line.value / referenceAmount) * 100,
    })),
    unclassifiedPositions: unclassified.map((line) => ({
      kind: "reported-balance-sheet-position",
      id: line.id,
      label: line.reportedLabel,
      amount: line.value,
      magnitudePercent: (line.value / referenceAmount) * 100,
    })),
    cashAndSecuritiesStatus: status,
    cashAndSecuritiesPosition:
      cashAndSecuritiesAmount === null
        ? null
        : {
            kind: "finpath-derived-balance-sheet-position",
            label: cashAndSecuritiesLabel,
            amount: cashAndSecuritiesAmount,
            magnitudePercent: (cashAndSecuritiesAmount / referenceAmount) * 100,
            componentIds: [
              statement.cashAndCashEquivalents.id,
              ...securities.map(({ line }) => line.id),
            ],
            includesNoncurrent: securities.some(
              ({ horizon }) => horizon === "non-current",
            ),
          },
    borrowingPosition: {
      kind: "finpath-derived-balance-sheet-position",
      label: statement.simpleBorrowings.label,
      amount: borrowingAmount,
      magnitudePercent: (borrowingAmount / referenceAmount) * 100,
      componentIds: statement.simpleBorrowings.inputs.map((line) => line.id),
    },
    scale: {
      kind: "shared-absolute-balance-scale",
      referenceAmount,
    },
  };
}

// Sorts supplemental lines into reviewed securities and anything else. It never
// throws: an unrecognised line only makes the cash and securities total
// unavailable, so shared Balance Sheet evidence (Balance Sheet lesson, Cash &
// Debt, Capstone) keeps working.
export function classifySupplementalFinancialAssets(
  lines: readonly ReportedBalanceSheetLine[],
): SupplementalFinancialAssetClassification {
  const securities: SupplementalFinancialAssetClassification["securities"] = [];
  const unclassified: ReportedBalanceSheetLine[] = [];
  for (const line of lines) {
    const horizon = securityHorizons.get(line.id);
    if (horizon) securities.push({ line, horizon });
    else unclassified.push(line);
  }
  const status: CashAndSecuritiesStatus =
    unclassified.length > 0
      ? "unavailable-unclassified-line"
      : securities.length > 0
        ? "calculated"
        : "no-reviewed-securities";
  return { securities, unclassified, status };
}

function buildCashAndSecuritiesEvidence(
  response: CompanyBalanceSheet,
  reported: (line: ReportedBalanceSheetLine, label: string) => ReportedEvidence,
): DerivedEvidence | null {
  const { statement } = response;
  const { securities, status } = classifySupplementalFinancialAssets(
    statement.supplementalFinancialAssets,
  );
  if (status !== "calculated") return null;
  const lines = [statement.cashAndCashEquivalents, ...securities.map(({ line }) => line)];
  const inputs = lines.map((line) => reported(line, line.reportedLabel));
  const exactResult = inputs.reduce(
    (sum, input) => sum + input.reportedFact.value,
    0,
  );
  const includesNoncurrent = securities.some(({ horizon }) => horizon === "non-current");
  const basis = nonCurrentSecuritiesBasis(response.company.ticker);
  return {
    kind: "derived",
    metric: { id: "cash-and-securities", label: cashAndSecuritiesLabel },
    inputs,
    calculation: {
      type: "sum-amount",
      formula: lines.map((line) => line.reportedLabel).join(" + "),
      exactResult,
      displayedResult: exactResult / 1_000_000_000,
      decimalPlaces: 3,
      roundingNote:
        "FinPath sums exact reported USD values, then changes the display to billions.",
      definitionNote:
        "Cash and cash equivalents plus the reviewed marketable-securities or short-term-investment lines on the same Balance Sheet date.",
    },
    limitation: `This is not a company-reported total.${
      includesNoncurrent
        ? ` It includes securities the company classifies as non-current${basis ? `: ${basis}` : ""}.`
        : ""
    } It is not every financial resource the company has, and this number alone does not prove financial strength, weakness, solvency, valuation, or investment quality.`,
  };
}

function buildSimpleBorrowingsEvidence(
  response: CompanyBalanceSheet,
  reported: (line: ReportedBalanceSheetLine, label: string) => ReportedEvidence,
): DerivedEvidence {
  const measure = response.statement.simpleBorrowings;
  const inputs = measure.inputs.map((line) => reported(line, line.reportedLabel));
  const exactResult = inputs.reduce(
    (sum, input) => sum + input.reportedFact.value,
    0,
  );
  if (exactResult !== measure.value) {
    throw new EvidenceDataError("Simple borrowings do not match their inputs.");
  }
  return {
    kind: "derived",
    metric: { id: "simple-borrowings", label: measure.label },
    inputs,
    calculation: {
      type: "sum-amount",
      formula: measure.formula,
      exactResult,
      displayedResult: exactResult / 1_000_000_000,
      decimalPlaces: 3,
      roundingNote:
        "FinPath sums exact reported USD values, then changes the display to billions.",
      definitionNote: measure.definition,
    },
    limitation:
      "This is not a company-reported Total Debt line. Debt definitions can vary. This lesson excludes lease obligations, and this number alone does not prove financial strength, weakness, solvency, valuation, or investment quality.",
  };
}

function buildDerivedLiabilities(
  response: CompanyBalanceSheet,
  reported: (line: ReportedBalanceSheetLine, label: string) => ReportedEvidence,
): DerivedEvidence {
  const line = response.statement.liabilities;
  if (line.evidenceKind !== "derived") {
    throw new EvidenceDataError("Expected derived Liabilities evidence.");
  }
  const inputs = line.inputs.map((input) => reported(input, input.reportedLabel));
  const exactResult = inputs.reduce(
    (sum, input) => sum + input.reportedFact.value,
    0,
  );
  if (exactResult !== line.value) {
    throw new EvidenceDataError("Derived Liabilities do not match their inputs.");
  }
  return {
    kind: "derived",
    metric: { id: "total-liabilities", label: "Liabilities" },
    inputs,
    calculation: {
      type: "sum-amount",
      formula: line.formula,
      exactResult,
      displayedResult: exactResult / 1_000_000_000,
      decimalPlaces: 3,
      roundingNote:
        "FinPath sums exact reported USD values, then changes the display to billions.",
      definitionNote:
        "The filing does not provide one usable Company Facts total for Liabilities in this reviewed context, so FinPath shows the complete validated sum.",
    },
    limitation:
      "This Liabilities total is FinPath-derived from the listed same-filing inputs. It is not labeled as a directly reported total.",
  };
}

function validateReportedLine(line: ReportedBalanceSheetLine): void {
  if (
    line.evidenceKind !== "reported" ||
    !line.id ||
    !line.taxonomyTag.trim() ||
    !line.taxonomyLabel.trim() ||
    !line.reportedLabel.trim() ||
    !Number.isSafeInteger(line.value) ||
    line.value < 0
  ) {
    throw new EvidenceDataError("Balance Sheet evidence contains an invalid reported line.");
  }
}

function safeSecFilingIndexUrl(
  sourceUrl: string,
  accession: string,
  cik: string,
): boolean {
  try {
    const parsed = new URL(sourceUrl);
    const accessionDirectory = accession.replaceAll("-", "");
    const normalizedCik = cik.replace(/^0+/, "");
    return (
      parsed.protocol === "https:" &&
      ["www.sec.gov", "sec.gov"].includes(parsed.hostname.toLowerCase()) &&
      parsed.pathname ===
        `/Archives/edgar/data/${normalizedCik}/${accessionDirectory}/${accession}-index.htm`
    );
  } catch {
    return false;
  }
}
