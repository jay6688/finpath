// The exact lines FinPath reviewed in each company's cash flow statement, in
// order, with the role each one plays. A statement that differs in any line is
// refused, and a company that isn't listed here has no reviewed layout: one
// company's lines are never used to read another's.
import type {
  CashFlowSectionId,
  CashFlowStatementLineId,
  CashFlowStatementLineRole,
} from "./api.ts";

type ProfileLine = readonly [CashFlowStatementLineId, CashFlowStatementLineRole];

/** The two groups lesson 6 walks through, in statement order. */
export type CashReconciliationGroupId =
  | "non-cash-effects"
  | "net-income-adjustments"
  | "operating-timing-effects";

export type OperatingAdjustmentRole =
  | "non-cash-adjustment"
  | "net-income-adjustment"
  | "operating-timing-adjustment";

export type CashFlowProfile = {
  companyName: string;
  /** The SEC's number for the company, as in its filing links. */
  cik: string;
  sections: Record<CashFlowSectionId, readonly ProfileLine[]>;
  operatingGroups: readonly [
    { id: CashReconciliationGroupId; role: OperatingAdjustmentRole },
    { id: CashReconciliationGroupId; role: OperatingAdjustmentRole },
  ];
  /** What the company calls the spending free cash flow takes off. */
  equipment: { short: string; purchases: string; full: string };
  /** Whether the filed statement has its own exchange-rate line. */
  hasExchangeRateLine: boolean;
  /** Lines lesson 7 offers to inspect. */
  representativeLines: readonly CashFlowStatementLineId[];
};

const profiles: Record<string, CashFlowProfile> = {
  AAPL: {
    companyName: "Apple",
    cik: "0000320193",
    sections: {
      operating: [
        ["net-income", "starting-line"],
        ["depreciation-and-amortization", "non-cash-adjustment"],
        ["share-based-compensation-expense", "non-cash-adjustment"],
        ["other", "non-cash-adjustment"],
        ["accounts-receivable-net", "operating-timing-adjustment"],
        ["vendor-non-trade-receivables", "operating-timing-adjustment"],
        ["inventories", "operating-timing-adjustment"],
        ["other-current-and-non-current-assets", "operating-timing-adjustment"],
        ["accounts-payable", "operating-timing-adjustment"],
        ["other-current-and-non-current-liabilities", "operating-timing-adjustment"],
        ["cash-generated-by-operating-activities", "final-total"],
      ],
      investing: [
        ["purchases-of-marketable-securities", "cash-outflow"],
        ["maturities-of-marketable-securities", "cash-inflow"],
        ["sales-of-marketable-securities", "cash-inflow"],
        ["payments-for-property-plant-and-equipment", "cash-outflow"],
        ["other-investing-activities", "cash-outflow"],
        ["cash-generated-by-investing-activities", "section-total"],
      ],
      financing: [
        ["taxes-related-to-net-share-settlement", "cash-outflow"],
        ["dividends-and-dividend-equivalents", "cash-outflow"],
        ["common-stock-repurchases", "cash-outflow"],
        ["term-debt-issuance-net", "cash-inflow"],
        ["term-debt-repayment", "cash-outflow"],
        ["commercial-paper-net", "signed-cash-flow"],
        ["other-financing-activities", "signed-cash-flow"],
        ["cash-used-in-financing-activities", "section-total"],
      ],
    },
    operatingGroups: [
      { id: "non-cash-effects", role: "non-cash-adjustment" },
      { id: "operating-timing-effects", role: "operating-timing-adjustment" },
    ],
    equipment: { short: "PP&E", purchases: "PP&E purchases", full: "property, plant and equipment" },
    hasExchangeRateLine: false,
    representativeLines: [
      "payments-for-property-plant-and-equipment",
      "maturities-of-marketable-securities",
      "common-stock-repurchases",
      "term-debt-issuance-net",
    ],
  },
  MSFT: {
    companyName: "Microsoft",
    cik: "0000789019",
    sections: {
      operating: [
        ["net-income", "starting-line"],
        ["depreciation-amortization-and-other", "net-income-adjustment"],
        ["share-based-compensation-expense", "net-income-adjustment"],
        ["net-recognized-losses-gains-on-investments-and-derivatives", "net-income-adjustment"],
        ["deferred-income-taxes", "net-income-adjustment"],
        ["accounts-receivable-net", "operating-timing-adjustment"],
        ["inventories", "operating-timing-adjustment"],
        ["other-current-assets", "operating-timing-adjustment"],
        ["other-long-term-assets", "operating-timing-adjustment"],
        ["accounts-payable", "operating-timing-adjustment"],
        ["unearned-revenue", "operating-timing-adjustment"],
        ["income-taxes", "operating-timing-adjustment"],
        ["other-current-liabilities", "operating-timing-adjustment"],
        ["other-long-term-liabilities", "operating-timing-adjustment"],
        ["cash-generated-by-operating-activities", "final-total"],
      ],
      investing: [
        ["payments-for-property-plant-and-equipment", "cash-outflow"],
        ["acquisitions-and-intangible-assets", "cash-outflow"],
        ["purchases-of-investments", "cash-outflow"],
        ["maturities-of-investments", "cash-inflow"],
        ["sales-of-investments", "cash-inflow"],
        ["other-investing-activities", "signed-cash-flow"],
        ["cash-generated-by-investing-activities", "section-total"],
      ],
      financing: [
        ["short-term-debt-net", "signed-cash-flow"],
        ["debt-issuance", "cash-inflow"],
        ["debt-repayment", "cash-outflow"],
        ["common-stock-issued", "cash-inflow"],
        ["common-stock-repurchases", "cash-outflow"],
        ["common-stock-dividends-paid", "cash-outflow"],
        ["other-financing-activities", "signed-cash-flow"],
        ["cash-used-in-financing-activities", "section-total"],
      ],
    },
    operatingGroups: [
      { id: "net-income-adjustments", role: "net-income-adjustment" },
      { id: "operating-timing-effects", role: "operating-timing-adjustment" },
    ],
    equipment: {
      short: "property and equipment",
      purchases: "additions to property and equipment",
      full: "property and equipment",
    },
    hasExchangeRateLine: true,
    representativeLines: [
      "payments-for-property-plant-and-equipment",
      "maturities-of-investments",
      "common-stock-repurchases",
      "debt-repayment",
    ],
  },
};

/** The reviewed layout for one company, or null when there is none. */
export function cashFlowProfile(ticker: string): CashFlowProfile | null {
  return Object.hasOwn(profiles, ticker) ? profiles[ticker] : null;
}
