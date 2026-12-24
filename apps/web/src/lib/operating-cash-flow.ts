import type {
  CashFlowStatementLine,
  CashFlowStatementLineId,
  CompanyCashFlowStatement,
} from "@/lib/api";
import {
  cashFlowProfile,
  type CashFlowProfile,
  type CashReconciliationGroupId,
  type OperatingAdjustmentRole,
} from "./cash-flow-profiles.ts";

export type { CashReconciliationGroupId } from "./cash-flow-profiles.ts";

export class OperatingCashFlowDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OperatingCashFlowDataError";
  }
}

export type AdjustmentDirection = "positive" | "negative" | "zero";

type LineSemanticRole = "non-cash-effect" | "net-income-adjustment" | "operating-timing-effect";

const lineSemanticRoles: Record<OperatingAdjustmentRole, LineSemanticRole> = {
  "non-cash-adjustment": "non-cash-effect",
  "net-income-adjustment": "net-income-adjustment",
  "operating-timing-adjustment": "operating-timing-effect",
};

export type OperatingCashFlowPresentationLine = {
  id: CashFlowStatementLineId;
  kind: "reported-line";
  semanticRole: LineSemanticRole;
  reportedRole: OperatingAdjustmentRole;
  amount: number;
  direction: AdjustmentDirection;
  magnitudePercent: number;
  evidenceAvailability: "reported";
};

export type OperatingCashFlowPresentationGroup = {
  id: CashReconciliationGroupId;
  kind: "finpath-derived-group";
  semanticRole: CashReconciliationGroupId;
  amount: number;
  direction: AdjustmentDirection;
  magnitudePercent: number;
  beforeAmount: number;
  afterAmount: number;
  intermediateAmount: number;
  evidenceAvailability: "derived-from-reported-lines";
  lines: OperatingCashFlowPresentationLine[];
};

export type OperatingCashFlowPresentation = {
  startingPoint: {
    id: "net-income";
    kind: "reported-endpoint";
    semanticRole: "starting-point";
    amount: number;
    evidenceAvailability: "reported";
  };
  adjustmentGroups: [
    OperatingCashFlowPresentationGroup,
    OperatingCashFlowPresentationGroup,
  ];
  adjustmentScale: {
    kind: "shared-absolute-adjustment-scale";
    referenceAmount: number;
  };
  netAdjustment: {
    kind: "finpath-derived-net-adjustment";
    semanticRole: "net-adjustment";
    amount: number;
    direction: AdjustmentDirection;
    magnitudePercent: number;
    evidenceAvailability: "derived-from-reported-lines";
  };
  result: {
    id: "cash-generated-by-operating-activities";
    kind: "reported-endpoint";
    semanticRole: "result";
    amount: number;
    evidenceAvailability: "reported";
  };
};

export function cashFlowLineMap(
  lines: CashFlowStatementLine[],
): Map<CashFlowStatementLineId, CashFlowStatementLine> {
  return new Map(lines.map((line) => [line.id, line]));
}

export function validateCashFlowStatementForLesson(
  statement: CompanyCashFlowStatement["statement"],
  /** `ticker` picks the reviewed layout; Apple's when left out. */
  expected: { fiscalYear: number; accession: string; ticker?: string },
): void {
  const profile = operatingProfile(expected.ticker);
  const operatingSections = statement.sections.filter(
    (section) => section.id === "operating",
  );
  const operatingLines = operatingSections[0]?.lines ?? [];
  const sourceUrl = safeSecFilingIndexUrl(statement.sourceUrl, statement.accession, profile.cik);

  if (
    statement.fiscalYear !== expected.fiscalYear ||
    statement.accession !== expected.accession ||
    statement.currency !== "USD" ||
    statement.form !== "10-K" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(statement.startDate) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(statement.endDate) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(statement.filedAt) ||
    !sourceUrl
  ) {
    throw new OperatingCashFlowDataError(incompleteRecord(profile));
  }
  assertCompleteOperatingReconciliation(profile, operatingSections.length, operatingLines);
}

export function buildOperatingCashFlowPresentation(
  statement: CompanyCashFlowStatement["statement"],
  ticker?: string,
): OperatingCashFlowPresentation {
  const profile = operatingProfile(ticker);
  const operatingSections = statement.sections.filter(
    (section) => section.id === "operating",
  );
  const operatingLines = operatingSections[0]?.lines ?? [];
  assertCompleteOperatingReconciliation(profile, operatingSections.length, operatingLines);

  const lines = cashFlowLineMap(operatingLines);
  const startingAmount = requiredLine(lines, "net-income").value;
  const resultAmount = requiredLine(
    lines,
    "cash-generated-by-operating-activities",
  ).value;
  const [firstGroup, secondGroup] = profile.operatingGroups.map((group) => ({
    ...group,
    lineIds: profile.sections.operating
      .filter(([, role]) => role === group.role)
      .map(([id]) => id),
  }));
  const firstAmount = sumLines(lines, firstGroup.lineIds);
  const secondAmount = sumLines(lines, secondGroup.lineIds);
  const referenceAmount = Math.max(
    Math.abs(firstAmount),
    Math.abs(secondAmount),
  );
  const netAdjustmentAmount = firstAmount + secondAmount;

  if (referenceAmount === 0) {
    throw new OperatingCashFlowDataError(
      "Operating cash-flow presentation requires a non-zero adjustment scale.",
    );
  }

  const first = buildGroup({
    id: firstGroup.id,
    reportedRole: firstGroup.role,
    lineIds: firstGroup.lineIds,
    lines,
    amount: firstAmount,
    referenceAmount,
    beforeAmount: startingAmount,
    intermediateAmount: startingAmount + firstAmount,
  });
  const second = buildGroup({
    id: secondGroup.id,
    reportedRole: secondGroup.role,
    lineIds: secondGroup.lineIds,
    lines,
    amount: secondAmount,
    referenceAmount,
    beforeAmount: startingAmount + firstAmount,
    intermediateAmount: startingAmount + firstAmount + secondAmount,
  });

  if (second.intermediateAmount !== resultAmount) {
    throw new OperatingCashFlowDataError(
      "Operating cash-flow adjustments do not reconcile to the reported total.",
    );
  }

  return {
    startingPoint: {
      id: "net-income",
      kind: "reported-endpoint",
      semanticRole: "starting-point",
      amount: startingAmount,
      evidenceAvailability: "reported",
    },
    adjustmentGroups: [first, second],
    adjustmentScale: {
      kind: "shared-absolute-adjustment-scale",
      referenceAmount,
    },
    netAdjustment: {
      kind: "finpath-derived-net-adjustment",
      semanticRole: "net-adjustment",
      amount: netAdjustmentAmount,
      direction: directionOf(netAdjustmentAmount),
      magnitudePercent: magnitudePercent(netAdjustmentAmount, referenceAmount),
      evidenceAvailability: "derived-from-reported-lines",
    },
    result: {
      id: "cash-generated-by-operating-activities",
      kind: "reported-endpoint",
      semanticRole: "result",
      amount: resultAmount,
      evidenceAvailability: "reported",
    },
  };
}

function operatingProfile(ticker = "AAPL"): CashFlowProfile {
  const profile = cashFlowProfile(ticker);
  if (!profile) {
    throw new OperatingCashFlowDataError(
      `No reviewed cash flow statement layout is available for ${ticker}.`,
    );
  }
  return profile;
}

const incompleteRecord = (profile: CashFlowProfile) =>
  `Operating Cash Flow lesson requires one complete validated ${profile.companyName} annual filing record.`;

function assertCompleteOperatingReconciliation(
  profile: CashFlowProfile,
  operatingSectionCount: number,
  lines: CashFlowStatementLine[],
): void {
  const expectedLines = profile.sections.operating;
  const actualLineIds = lines.map((line) => line.id);
  const uniqueIds = new Set(actualLineIds);
  if (
    operatingSectionCount !== 1 ||
    actualLineIds.length !== expectedLines.length ||
    uniqueIds.size !== expectedLines.length ||
    actualLineIds.some((lineId, index) => lineId !== expectedLines[index][0]) ||
    lines.some(
      (line, index) =>
        !Number.isSafeInteger(line.value) ||
        line.role !== expectedLines[index][1],
    )
  ) {
    throw new OperatingCashFlowDataError(incompleteRecord(profile));
  }

  const total = lines.slice(0, -1).reduce((sum, line) => sum + line.value, 0);
  if (total !== lines.at(-1)?.value) {
    throw new OperatingCashFlowDataError(
      "Operating cash-flow adjustments do not reconcile to the reported total.",
    );
  }
}

function buildGroup({
  id,
  reportedRole,
  lineIds,
  lines,
  amount,
  referenceAmount,
  beforeAmount,
  intermediateAmount,
}: {
  id: OperatingCashFlowPresentationGroup["id"];
  reportedRole: OperatingCashFlowPresentationLine["reportedRole"];
  lineIds: CashFlowStatementLineId[];
  lines: Map<CashFlowStatementLineId, CashFlowStatementLine>;
  amount: number;
  referenceAmount: number;
  beforeAmount: number;
  intermediateAmount: number;
}): OperatingCashFlowPresentationGroup {
  return {
    id,
    kind: "finpath-derived-group",
    semanticRole: id,
    amount,
    direction: directionOf(amount),
    magnitudePercent: magnitudePercent(amount, referenceAmount),
    beforeAmount,
    afterAmount: intermediateAmount,
    intermediateAmount,
    evidenceAvailability: "derived-from-reported-lines",
    lines: lineIds.map((lineId) => {
      const line = requiredLine(lines, lineId);
      return {
        id: line.id,
        kind: "reported-line",
        semanticRole: lineSemanticRoles[reportedRole],
        reportedRole,
        amount: line.value,
        direction: directionOf(line.value),
        magnitudePercent: magnitudePercent(line.value, referenceAmount),
        evidenceAvailability: "reported",
      };
    }),
  };
}

function requiredLine(
  lines: Map<CashFlowStatementLineId, CashFlowStatementLine>,
  id: CashFlowStatementLineId,
): CashFlowStatementLine {
  const line = lines.get(id);
  if (!line) {
    throw new OperatingCashFlowDataError(
      `Operating cash-flow presentation is missing ${id}.`,
    );
  }
  return line;
}

function sumLines(
  lines: Map<CashFlowStatementLineId, CashFlowStatementLine>,
  ids: CashFlowStatementLineId[],
): number {
  return ids.reduce((sum, id) => sum + requiredLine(lines, id).value, 0);
}

function directionOf(amount: number): AdjustmentDirection {
  if (amount > 0) return "positive";
  if (amount < 0) return "negative";
  return "zero";
}

function magnitudePercent(amount: number, referenceAmount: number): number {
  return Number(((Math.abs(amount) / referenceAmount) * 100).toFixed(6));
}

/** The folder is the company's own CIK. An accession number starts with whoever
    submitted the filing, which can be a filing agent instead of the company. */
function safeSecFilingIndexUrl(sourceUrl: string, accession: string, cik: string): boolean {
  try {
    const parsed = new URL(sourceUrl);
    if (!/^\d{10}-\d{2}-\d{6}$/.test(accession)) {
      return false;
    }

    const filerDirectory = cik.replace(/^0+/, "");
    const accessionDirectory = accession.replaceAll("-", "");
    return (
      parsed.protocol === "https:" &&
      ["sec.gov", "www.sec.gov"].includes(parsed.hostname.toLowerCase()) &&
      parsed.port === "" &&
      parsed.username === "" &&
      parsed.password === "" &&
      parsed.search === "" &&
      parsed.hash === "" &&
      parsed.pathname ===
        `/Archives/edgar/data/${filerDirectory}/${accessionDirectory}/${accession}-index.htm`
    );
  } catch {
    return false;
  }
}
