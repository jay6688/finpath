import type {
  CashFlowSectionId,
  CashFlowStatementLine,
  CashFlowStatementLineId,
  CompanyCashFlowStatement,
} from "./api.ts";
import { cashFlowProfile } from "./cash-flow-profiles.ts";
import {
  OperatingCashFlowDataError,
  validateCashFlowStatementForLesson,
} from "./operating-cash-flow.ts";

export class CashFlowLearningDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CashFlowLearningDataError";
  }
}

export type CashDirection = "inflow" | "outflow" | "none";

export type CashActivityPresentationLine = {
  id: CashFlowStatementLineId;
  kind: "reported-line";
  role: "cash-inflow" | "cash-outflow" | "signed-cash-flow";
  amount: number;
  direction: CashDirection;
  magnitudePercent: number;
  evidenceAvailability: "reported";
};

export type CashActivityPresentationSection = {
  id: CashFlowSectionId;
  kind: "reported-section-total";
  amount: number;
  direction: CashDirection;
  magnitudePercent: number;
  evidenceAvailability: "reported";
  lines: CashActivityPresentationLine[];
};

export type CashActivityPresentation = {
  activities: [
    CashActivityPresentationSection,
    CashActivityPresentationSection,
    CashActivityPresentationSection,
  ];
  activityScale: {
    kind: "shared-absolute-activity-scale";
    referenceAmount: number;
  };
  childScale: {
    kind: "shared-absolute-child-line-scale";
    referenceAmount: number;
  };
  /** The filing's own exchange-rate line; null when the statement has none. */
  exchangeRates: {
    amount: number;
    direction: CashDirection;
    kind: "reported-exchange-rate-effect";
    magnitudePercent: number;
  } | null;
  change: {
    id: "net-change-in-cash";
    amount: number;
    direction: CashDirection;
    kind: "reported-cash-change";
    magnitudePercent: number;
  };
  balance: {
    beginning: number;
    change: number;
    ending: number;
  };
};

export type SimpleFreeCashFlowDerivation = {
  operatingCashFlow: number;
  propertyPlantEquipmentPurchases: number;
  exactValue: number;
  displayBillions: number;
};

type SignedAmountDirection = "positive" | "negative" | "zero";

export type FreeCashFlowPresentation = {
  operatingCashFlow: {
    kind: "reported-input";
    amount: number;
    direction: SignedAmountDirection;
    magnitudePercent: number;
  };
  propertyPlantEquipment: {
    kind: "reported-input-with-normalized-deduction";
    statementCashEffect: number;
    deductionMagnitude: number;
    direction: "negative";
    magnitudePercent: number;
  };
  freeCashFlow: {
    kind: "finpath-derived-result";
    amount: number;
    direction: SignedAmountDirection;
    magnitudePercent: number;
  };
  scale: {
    kind: "shared-absolute-derivation-scale";
    referenceAmount: number;
  };
  derivation: SimpleFreeCashFlowDerivation;
};

export function cashFlowSections(
  statement: CompanyCashFlowStatement["statement"],
): Map<CashFlowSectionId, CashFlowStatementLine[]> {
  return new Map(statement.sections.map((section) => [section.id, section.lines]));
}

export function cashFlowStatementLines(
  statement: CompanyCashFlowStatement["statement"],
): CashFlowStatementLine[] {
  return statement.sections.flatMap((section) => section.lines);
}

export function validateCompleteCashFlowStatement(
  statement: CompanyCashFlowStatement["statement"],
  expected: { fiscalYear: number; accession: string; ticker?: string },
): void {
  try {
    validateCashFlowStatementForLesson(statement, expected);
  } catch (error) {
    if (error instanceof OperatingCashFlowDataError) {
      throw new CashFlowLearningDataError(error.message);
    }
    throw error;
  }
  // The call above already refused a company without a reviewed layout.
  const profile = cashFlowProfile(expected.ticker ?? "AAPL");
  if (!profile) throw new CashFlowLearningDataError("No reviewed cash flow statement layout.");

  if (
    statement.sections.length !== 3 ||
    statement.sections.some(
      (section, index) =>
        section.id !== (["operating", "investing", "financing"] as const)[index] ||
        section.lines.length !== profile.sections[section.id].length ||
        section.lines.some(
          (line, lineIndex) =>
            line.id !== profile.sections[section.id][lineIndex][0] ||
            line.role !== profile.sections[section.id][lineIndex][1] ||
            !Number.isSafeInteger(line.value),
        ),
    )
  ) {
    throw new CashFlowLearningDataError(
      "Cash Flow lessons require one complete ordered annual statement.",
    );
  }

  for (const section of statement.sections) {
    const detailTotal = section.lines
      .slice(0, -1)
      .reduce((sum, line) => sum + line.value, 0);
    if (detailTotal !== section.lines.at(-1)?.value) {
      throw new CashFlowLearningDataError(
        `${section.id} cash-flow lines do not reconcile to the reported total.`,
      );
    }
  }

  const movement = statement.cashMovement;
  const activityTotal = statement.sections.reduce(
    (sum, section) => sum + (section.lines.at(-1)?.value ?? Number.NaN),
    0,
  );
  // The filed statement either has an exchange-rate line or it doesn't; a missing
  // line is never read as zero, and an unexpected one is never ignored.
  const exchangeRates = movement.exchangeRateEffect ?? null;
  if (
    (exchangeRates !== null) !== profile.hasExchangeRateLine ||
    (exchangeRates !== null &&
      (exchangeRates.id !== "effect-of-exchange-rates" ||
        exchangeRates.role !== "exchange-rate-effect" ||
        !Number.isSafeInteger(exchangeRates.value)))
  ) {
    throw new CashFlowLearningDataError(
      "The exchange-rate line does not match the reviewed statement.",
    );
  }
  if (
    movement.beginningCash.id !== "beginning-cash" ||
    movement.netChange.id !== "net-change-in-cash" ||
    movement.netChange.role !== "cash-change" ||
    movement.endingCash.id !== "ending-cash" ||
    !Number.isSafeInteger(movement.beginningCash.value) ||
    !Number.isSafeInteger(movement.netChange.value) ||
    !Number.isSafeInteger(movement.endingCash.value) ||
    movement.beginningCash.asOfDate !== previousIsoDate(statement.startDate) ||
    movement.endingCash.asOfDate !== statement.endDate ||
    activityTotal + (exchangeRates?.value ?? 0) !== movement.netChange.value ||
    movement.beginningCash.value + movement.netChange.value !== movement.endingCash.value
  ) {
    throw new CashFlowLearningDataError(
      "Cash-flow activity totals must reconcile from beginning cash to ending cash.",
    );
  }

  const ppAndE = statement.sections[1].lines.find(
    (line) => line.id === "payments-for-property-plant-and-equipment",
  );
  if (!ppAndE || ppAndE.value >= 0) {
    throw new CashFlowLearningDataError(
      "PP&E purchases must be a validated cash outflow before deriving Free Cash Flow.",
    );
  }
}

export function buildCashActivityPresentation(
  statement: CompanyCashFlowStatement["statement"],
  expected: { fiscalYear: number; accession: string; ticker?: string },
): CashActivityPresentation {
  validateCompleteCashFlowStatement(statement, expected);

  const activityTotals = statement.sections.map((section) => {
    const total = section.lines.at(-1);
    if (!total) {
      throw new CashFlowLearningDataError(
        `${section.id} cash-flow activity requires a reported total.`,
      );
    }
    return total.value;
  });
  const activityReferenceAmount = Math.max(
    ...activityTotals.map((amount) => Math.abs(amount)),
  );
  const childLines = statement.sections
    .filter((section) => section.id !== "operating")
    .flatMap((section) => section.lines.slice(0, -1));
  const childReferenceAmount = Math.max(
    ...childLines.map((line) => Math.abs(line.value)),
  );
  if (activityReferenceAmount === 0 || childReferenceAmount === 0) {
    throw new CashFlowLearningDataError(
      "Cash Activity presentation requires non-zero shared scales.",
    );
  }

  const activities = statement.sections.map((section, index) => ({
    id: section.id,
    kind: "reported-section-total" as const,
    amount: activityTotals[index],
    direction: cashDirection(activityTotals[index]),
    magnitudePercent:
      (Math.abs(activityTotals[index]) / activityReferenceAmount) * 100,
    evidenceAvailability: "reported" as const,
    lines:
      section.id === "operating"
        ? []
        : section.lines.slice(0, -1).map((line) => {
            if (
              line.role !== "cash-inflow" &&
              line.role !== "cash-outflow" &&
              line.role !== "signed-cash-flow"
            ) {
              throw new CashFlowLearningDataError(
                `${line.id} does not have a supported cash-activity role.`,
              );
            }
            return {
              id: line.id,
              kind: "reported-line" as const,
              role: line.role,
              amount: line.value,
              direction: cashDirection(line.value),
              magnitudePercent:
                (Math.abs(line.value) / childReferenceAmount) * 100,
              evidenceAvailability: "reported" as const,
            };
          }),
  })) as CashActivityPresentation["activities"];
  const netChange = statement.cashMovement.netChange.value;
  const exchangeRates = statement.cashMovement.exchangeRateEffect?.value ?? null;

  return {
    activities,
    activityScale: {
      kind: "shared-absolute-activity-scale",
      referenceAmount: activityReferenceAmount,
    },
    childScale: {
      kind: "shared-absolute-child-line-scale",
      referenceAmount: childReferenceAmount,
    },
    exchangeRates:
      exchangeRates === null
        ? null
        : {
            amount: exchangeRates,
            direction: cashDirection(exchangeRates),
            kind: "reported-exchange-rate-effect",
            magnitudePercent: (Math.abs(exchangeRates) / activityReferenceAmount) * 100,
          },
    change: {
      id: "net-change-in-cash",
      amount: netChange,
      direction: cashDirection(netChange),
      kind: "reported-cash-change",
      magnitudePercent: (Math.abs(netChange) / activityReferenceAmount) * 100,
    },
    balance: {
      beginning: statement.cashMovement.beginningCash.value,
      change: netChange,
      ending: statement.cashMovement.endingCash.value,
    },
  };
}

export function deriveSimpleFreeCashFlow(
  statement: CompanyCashFlowStatement["statement"],
): SimpleFreeCashFlowDerivation {
  const lines = cashFlowStatementLines(statement);
  const operatingCashFlow = uniqueLineValue(
    lines,
    "cash-generated-by-operating-activities",
  );
  const ppAndECashEffect = uniqueLineValue(
    lines,
    "payments-for-property-plant-and-equipment",
  );
  if (ppAndECashEffect >= 0) {
    throw new CashFlowLearningDataError(
      "Simple Free Cash Flow requires PP&E purchases to be a cash outflow.",
    );
  }

  const propertyPlantEquipmentPurchases = Math.abs(ppAndECashEffect);
  const exactValue = operatingCashFlow - propertyPlantEquipmentPurchases;
  if (!Number.isSafeInteger(exactValue)) {
    throw new CashFlowLearningDataError("Free Cash Flow could not be derived exactly.");
  }
  return {
    operatingCashFlow,
    propertyPlantEquipmentPurchases,
    exactValue,
    displayBillions: exactValue / 1_000_000_000,
  };
}

export function buildFreeCashFlowPresentation(
  statement: CompanyCashFlowStatement["statement"],
  expected: { fiscalYear: number; accession: string; ticker?: string },
): FreeCashFlowPresentation {
  validateCompleteCashFlowStatement(statement, expected);
  const derivation = deriveSimpleFreeCashFlow(statement);
  const statementCashEffect = -derivation.propertyPlantEquipmentPurchases;
  const referenceAmount = Math.max(
    Math.abs(derivation.operatingCashFlow),
    derivation.propertyPlantEquipmentPurchases,
    Math.abs(derivation.exactValue),
  );
  if (referenceAmount === 0) {
    throw new CashFlowLearningDataError(
      "Free Cash Flow presentation requires a non-zero shared scale.",
    );
  }

  return {
    operatingCashFlow: {
      kind: "reported-input",
      amount: derivation.operatingCashFlow,
      direction: signedAmountDirection(derivation.operatingCashFlow),
      magnitudePercent:
        (Math.abs(derivation.operatingCashFlow) / referenceAmount) * 100,
    },
    propertyPlantEquipment: {
      kind: "reported-input-with-normalized-deduction",
      statementCashEffect,
      deductionMagnitude: derivation.propertyPlantEquipmentPurchases,
      direction: "negative",
      magnitudePercent:
        (derivation.propertyPlantEquipmentPurchases / referenceAmount) * 100,
    },
    freeCashFlow: {
      kind: "finpath-derived-result",
      amount: derivation.exactValue,
      direction: signedAmountDirection(derivation.exactValue),
      magnitudePercent: (Math.abs(derivation.exactValue) / referenceAmount) * 100,
    },
    scale: {
      kind: "shared-absolute-derivation-scale",
      referenceAmount,
    },
    derivation,
  };
}

function uniqueLineValue(
  lines: CashFlowStatementLine[],
  lineId: CashFlowStatementLineId,
): number {
  const matches = lines.filter((line) => line.id === lineId);
  if (matches.length !== 1 || !Number.isSafeInteger(matches[0].value)) {
    throw new CashFlowLearningDataError(`Expected exactly one ${lineId} line.`);
  }
  return matches[0].value;
}

function previousIsoDate(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return "";
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

function cashDirection(amount: number): CashDirection {
  if (amount > 0) return "inflow";
  if (amount < 0) return "outflow";
  return "none";
}

function signedAmountDirection(amount: number): SignedAmountDirection {
  if (amount > 0) return "positive";
  if (amount < 0) return "negative";
  return "zero";
}
