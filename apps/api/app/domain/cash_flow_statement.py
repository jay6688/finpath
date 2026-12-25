from dataclasses import dataclass
from datetime import date, timedelta
import math
from typing import Any, Literal

from app.schemas.company import (
    CashBalanceFact,
    CashFlowSection,
    CashFlowSectionId,
    CashFlowStatement,
    CashFlowStatementLine,
    CashFlowStatementLineId,
    CashFlowStatementLineRole,
    CashMovement,
)
from app.services.sec.provenance import (
    build_filing_index_url,
    require_company_facts_cik,
)


ANNUAL_FORMS = {"10-K", "10-K/A"}
MIN_ANNUAL_DAYS = 300
MAX_ANNUAL_DAYS = 430


class CashFlowStatementUnavailableError(ValueError):
    pass


@dataclass(frozen=True)
class LineSpec:
    id: CashFlowStatementLineId
    taxonomy_tag: str
    role: CashFlowStatementLineRole
    cash_effect_multiplier: int = 1
    # Not "us-gaap" when the company defined the tag itself.
    taxonomy: Literal["us-gaap", "msft"] = "us-gaap"


@dataclass(frozen=True)
class SectionSpec:
    id: CashFlowSectionId
    lines: tuple[LineSpec, ...]


@dataclass(frozen=True)
class FilingDataFile:
    """The reviewed filing's own XBRL file, for tags Company Facts leaves out."""

    accession: str
    file_name: str
    namespace: str


@dataclass(frozen=True)
class CashFlowStatementSpec:
    sections: tuple[SectionSpec, ...]
    net_change: LineSpec
    cash_balance_tag: str
    exchange_rate_effect: LineSpec | None = None
    filing_data: FilingDataFile | None = None


# Company Facts sometimes exposes a positive payment magnitude even when the
# filed cash-flow statement presents that payment as a cash outflow. Explicit
# multipliers keep every normalization visible and testable.
APPLE_SECTION_SPECS = (
    SectionSpec(
        "operating",
        (
            LineSpec("net-income", "NetIncomeLoss", "starting-line"),
            LineSpec(
                "depreciation-and-amortization",
                "DepreciationDepletionAndAmortization",
                "non-cash-adjustment",
            ),
            LineSpec(
                "share-based-compensation-expense",
                "ShareBasedCompensation",
                "non-cash-adjustment",
            ),
            LineSpec("other", "OtherNoncashIncomeExpense", "non-cash-adjustment", -1),
            LineSpec(
                "accounts-receivable-net",
                "IncreaseDecreaseInAccountsReceivable",
                "operating-timing-adjustment",
                -1,
            ),
            LineSpec(
                "vendor-non-trade-receivables",
                "IncreaseDecreaseInOtherReceivables",
                "operating-timing-adjustment",
                -1,
            ),
            LineSpec(
                "inventories",
                "IncreaseDecreaseInInventories",
                "operating-timing-adjustment",
                -1,
            ),
            LineSpec(
                "other-current-and-non-current-assets",
                "IncreaseDecreaseInOtherOperatingAssets",
                "operating-timing-adjustment",
                -1,
            ),
            LineSpec(
                "accounts-payable",
                "IncreaseDecreaseInAccountsPayable",
                "operating-timing-adjustment",
            ),
            LineSpec(
                "other-current-and-non-current-liabilities",
                "IncreaseDecreaseInOtherOperatingLiabilities",
                "operating-timing-adjustment",
            ),
            LineSpec(
                "cash-generated-by-operating-activities",
                "NetCashProvidedByUsedInOperatingActivities",
                "final-total",
            ),
        ),
    ),
    SectionSpec(
        "investing",
        (
            LineSpec(
                "purchases-of-marketable-securities",
                "PaymentsToAcquireAvailableForSaleSecuritiesDebt",
                "cash-outflow",
                -1,
            ),
            LineSpec(
                "maturities-of-marketable-securities",
                "ProceedsFromMaturitiesPrepaymentsAndCallsOfAvailableForSaleSecurities",
                "cash-inflow",
            ),
            LineSpec(
                "sales-of-marketable-securities",
                "ProceedsFromSaleOfAvailableForSaleSecuritiesDebt",
                "cash-inflow",
            ),
            LineSpec(
                "payments-for-property-plant-and-equipment",
                "PaymentsToAcquirePropertyPlantAndEquipment",
                "cash-outflow",
                -1,
            ),
            LineSpec(
                "other-investing-activities",
                "PaymentsForProceedsFromOtherInvestingActivities",
                "cash-outflow",
                -1,
            ),
            LineSpec(
                "cash-generated-by-investing-activities",
                "NetCashProvidedByUsedInInvestingActivities",
                "section-total",
            ),
        ),
    ),
    SectionSpec(
        "financing",
        (
            LineSpec(
                "taxes-related-to-net-share-settlement",
                "PaymentsRelatedToTaxWithholdingForShareBasedCompensation",
                "cash-outflow",
                -1,
            ),
            LineSpec(
                "dividends-and-dividend-equivalents",
                "PaymentsOfDividends",
                "cash-outflow",
                -1,
            ),
            LineSpec(
                "common-stock-repurchases",
                "PaymentsForRepurchaseOfCommonStock",
                "cash-outflow",
                -1,
            ),
            LineSpec(
                "term-debt-issuance-net",
                "ProceedsFromIssuanceOfLongTermDebt",
                "cash-inflow",
            ),
            LineSpec(
                "term-debt-repayment",
                "RepaymentsOfLongTermDebt",
                "cash-outflow",
                -1,
            ),
            LineSpec(
                "commercial-paper-net",
                "ProceedsFromRepaymentsOfCommercialPaper",
                "signed-cash-flow",
            ),
            LineSpec(
                "other-financing-activities",
                "ProceedsFromPaymentsForOtherFinancingActivities",
                "signed-cash-flow",
            ),
            LineSpec(
                "cash-used-in-financing-activities",
                "NetCashProvidedByUsedInFinancingActivities",
                "section-total",
            ),
        ),
    ),
)

# Microsoft's own lines, in its own order within each section. Microsoft prints
# Financing before Investing; FinPath always returns operating, investing,
# financing.
MICROSOFT_SECTION_SPECS = (
    SectionSpec(
        "operating",
        (
            LineSpec(
                "net-income",
                "NetIncomeLoss",
                "starting-line",
            ),
            LineSpec(
                "depreciation-amortization-and-other",
                "DepreciationAmortizationAndOther",
                "net-income-adjustment",
                1,
                "msft",
            ),
            LineSpec(
                "share-based-compensation-expense",
                "ShareBasedCompensation",
                "net-income-adjustment",
            ),
            LineSpec(
                "net-recognized-losses-gains-on-investments-and-derivatives",
                "GainLossOnInvestmentsAndDerivativeInstruments",
                "net-income-adjustment",
                -1,
                "msft",
            ),
            LineSpec(
                "deferred-income-taxes",
                "DeferredIncomeTaxesAndTaxCredits",
                "net-income-adjustment",
            ),
            LineSpec(
                "accounts-receivable-net",
                "IncreaseDecreaseInAccountsReceivable",
                "operating-timing-adjustment",
                -1,
            ),
            LineSpec(
                "inventories",
                "IncreaseDecreaseInInventories",
                "operating-timing-adjustment",
                -1,
            ),
            LineSpec(
                "other-current-assets",
                "IncreaseDecreaseInOtherCurrentAssets",
                "operating-timing-adjustment",
                -1,
            ),
            LineSpec(
                "other-long-term-assets",
                "IncreaseDecreaseInOtherNoncurrentAssets",
                "operating-timing-adjustment",
                -1,
            ),
            LineSpec(
                "accounts-payable",
                "IncreaseDecreaseInAccountsPayable",
                "operating-timing-adjustment",
            ),
            LineSpec(
                "unearned-revenue",
                "IncreaseDecreaseInContractWithCustomerLiability",
                "operating-timing-adjustment",
            ),
            LineSpec(
                "income-taxes",
                "IncreaseDecreaseInAccruedIncomeTaxesPayable",
                "operating-timing-adjustment",
            ),
            LineSpec(
                "other-current-liabilities",
                "IncreaseDecreaseInOtherCurrentLiabilities",
                "operating-timing-adjustment",
            ),
            LineSpec(
                "other-long-term-liabilities",
                "IncreaseDecreaseInOtherNoncurrentLiabilities",
                "operating-timing-adjustment",
            ),
            LineSpec(
                "cash-generated-by-operating-activities",
                "NetCashProvidedByUsedInOperatingActivities",
                "final-total",
            ),
        ),
    ),
    SectionSpec(
        "investing",
        (
            LineSpec(
                "payments-for-property-plant-and-equipment",
                "PaymentsToAcquirePropertyPlantAndEquipment",
                "cash-outflow",
                -1,
            ),
            LineSpec(
                "acquisitions-and-intangible-assets",
                "AcquisitionsNetOfCashAcquiredAndPurchasesOfIntangibleAndOtherAssets",
                "cash-outflow",
                -1,
                "msft",
            ),
            LineSpec(
                "purchases-of-investments",
                "PaymentsToAcquireInvestments",
                "cash-outflow",
                -1,
            ),
            LineSpec(
                "maturities-of-investments",
                "ProceedsFromMaturitiesPrepaymentsAndCallsOfAvailableForSaleSecurities",
                "cash-inflow",
            ),
            LineSpec(
                "sales-of-investments",
                "ProceedsFromInvestments",
                "cash-inflow",
                1,
                "msft",
            ),
            LineSpec(
                "other-investing-activities",
                "PaymentsForProceedsFromOtherInvestingActivities",
                "signed-cash-flow",
                -1,
            ),
            LineSpec(
                "cash-generated-by-investing-activities",
                "NetCashProvidedByUsedInInvestingActivities",
                "section-total",
            ),
        ),
    ),
    SectionSpec(
        "financing",
        (
            LineSpec(
                "short-term-debt-net",
                "ProceedsFromRepaymentsOfShortTermDebtMaturingInThreeMonthsOrLess",
                "signed-cash-flow",
            ),
            LineSpec(
                "debt-issuance",
                "ProceedsFromDebtMaturingInMoreThanThreeMonths",
                "cash-inflow",
            ),
            LineSpec(
                "debt-repayment",
                "RepaymentsOfDebtMaturingInMoreThanThreeMonths",
                "cash-outflow",
                -1,
            ),
            LineSpec(
                "common-stock-issued",
                "ProceedsFromIssuanceOfCommonStock",
                "cash-inflow",
            ),
            LineSpec(
                "common-stock-repurchases",
                "PaymentsForRepurchaseOfCommonStock",
                "cash-outflow",
                -1,
            ),
            LineSpec(
                "common-stock-dividends-paid",
                "PaymentsOfDividendsCommonStock",
                "cash-outflow",
                -1,
            ),
            LineSpec(
                "other-financing-activities",
                "ProceedsFromPaymentsForOtherFinancingActivities",
                "signed-cash-flow",
            ),
            LineSpec(
                "cash-used-in-financing-activities",
                "NetCashProvidedByUsedInFinancingActivities",
                "section-total",
            ),
        ),
    ),
)

NET_CHANGE_SPEC = LineSpec(
    "net-change-in-cash",
    "CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalentsPeriodIncreaseDecreaseIncludingExchangeRateEffect",
    "cash-change",
)
CASH_BALANCE_TAG = "CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents"

# A statement profile records one reviewed company's filing presentation and
# taxonomy choices. The response model is reusable, but an unreviewed company
# must fail honestly instead of inheriting Apple's required rows or signs.
STATEMENT_SPECS = {
    # Apple's FY2024 10-K uses the same tags and sign conventions as FY2025;
    # every section, the net change and beginning-to-ending cash reconcile.
    ("0000320193", 2024): CashFlowStatementSpec(
        sections=APPLE_SECTION_SPECS,
        net_change=NET_CHANGE_SPEC,
        cash_balance_tag=CASH_BALANCE_TAG,
    ),
    ("0000320193", 2025): CashFlowStatementSpec(
        sections=APPLE_SECTION_SPECS,
        net_change=NET_CHANGE_SPEC,
        cash_balance_tag=CASH_BALANCE_TAG,
    ),
    # Compared line by line with the FY2026 10-K: same lines, tags and signs.
    # Investing activities are a net outflow this year, and term debt issuance
    # is reported to the SEC as exactly 0 (a dash in the printed statement).
    ("0000320193", 2026): CashFlowStatementSpec(
        sections=APPLE_SECTION_SPECS,
        net_change=NET_CHANGE_SPEC,
        cash_balance_tag=CASH_BALANCE_TAG,
    ),
    # Microsoft's FY2026 10-K. Four lines use tags Microsoft defined itself, which
    # Company Facts leaves out, so they are read from the same filing's data file.
    # The three activities do not add up to the change in cash on their own: the
    # exchange-rate line is part of the filed reconciliation.
    ("0000789019", 2026): CashFlowStatementSpec(
        sections=MICROSOFT_SECTION_SPECS,
        exchange_rate_effect=LineSpec(
            "effect-of-exchange-rates",
            "EffectOfExchangeRateOnCashCashEquivalentsRestrictedCashAndRestrictedCashEquivalentsIncludingDisposalGroupAndDiscontinuedOperations",
            "exchange-rate-effect",
        ),
        net_change=NET_CHANGE_SPEC,
        cash_balance_tag=CASH_BALANCE_TAG,
        filing_data=FilingDataFile(
            accession="0001193125-26-323660",
            file_name="msft-20260630_htm.xml",
            namespace="http://www.microsoft.com/20260630",
        ),
    ),
}


@dataclass(frozen=True)
class FactContext:
    fiscal_year: int
    start_date: date
    end_date: date
    form: str
    filed_at: date
    accession: str


@dataclass(frozen=True)
class NormalizedFact:
    context: FactContext
    value: int


def filing_data_for(*, cik: str, fiscal_year: int) -> FilingDataFile | None:
    """The filing data file this statement also needs, if any."""
    return _statement_spec_for(cik=cik, fiscal_year=fiscal_year).filing_data


def extract_cash_flow_statement(
    company_facts: dict[str, Any],
    *,
    cik: str,
    fiscal_year: int,
    filing_facts: dict[str, Any] | None = None,
) -> CashFlowStatement:
    statement_spec = _statement_spec_for(cik=cik, fiscal_year=fiscal_year)
    require_company_facts_cik(company_facts, cik, CashFlowStatementUnavailableError)
    operating_total_spec = statement_spec.sections[0].lines[-1]
    anchor_facts, _ = _facts_for_tag(company_facts, operating_total_spec.taxonomy_tag)
    anchor = _select_anchor(anchor_facts, fiscal_year=fiscal_year)

    if statement_spec.filing_data is not None:
        _validate_filing_facts(
            filing_facts,
            expected=statement_spec.filing_data,
            context=anchor.context,
            cik=cik,
        )

    def extract_line(spec: LineSpec) -> CashFlowStatementLine:
        if spec.taxonomy == "us-gaap":
            return _extract_line(company_facts, spec, anchor.context)
        return _extract_filing_line(filing_facts, spec, anchor.context)

    sections = [
        CashFlowSection(
            id=section_spec.id,
            lines=[extract_line(spec) for spec in section_spec.lines],
        )
        for section_spec in statement_spec.sections
    ]
    exchange_rate_effect = (
        extract_line(statement_spec.exchange_rate_effect)
        if statement_spec.exchange_rate_effect
        else None
    )
    net_change = extract_line(statement_spec.net_change)
    balance_facts, balance_label = _facts_for_tag(
        company_facts,
        statement_spec.cash_balance_tag,
    )
    beginning_date = anchor.context.start_date - timedelta(days=1)
    beginning_cash = CashBalanceFact(
        id="beginning-cash",
        taxonomyTag=statement_spec.cash_balance_tag,
        taxonomyLabel=balance_label,
        value=_instant_value_for_context(
            balance_facts,
            expected_context=anchor.context,
            expected_date=beginning_date,
            taxonomy_tag=statement_spec.cash_balance_tag,
        ),
        asOfDate=beginning_date,
    )
    ending_cash = CashBalanceFact(
        id="ending-cash",
        taxonomyTag=statement_spec.cash_balance_tag,
        taxonomyLabel=balance_label,
        value=_instant_value_for_context(
            balance_facts,
            expected_context=anchor.context,
            expected_date=anchor.context.end_date,
            taxonomy_tag=statement_spec.cash_balance_tag,
        ),
        asOfDate=anchor.context.end_date,
    )
    cash_movement = CashMovement(
        beginningCash=beginning_cash,
        exchangeRateEffect=exchange_rate_effect,
        netChange=net_change,
        endingCash=ending_cash,
    )
    _validate_statement(sections, cash_movement)

    return CashFlowStatement(
        fiscalYear=fiscal_year,
        startDate=anchor.context.start_date,
        endDate=anchor.context.end_date,
        currency="USD",
        form=anchor.context.form,
        filedAt=anchor.context.filed_at,
        accession=anchor.context.accession,
        sourceUrl=build_filing_index_url(cik, anchor.context.accession),
        sections=sections,
        cashMovement=cash_movement,
    )


def _statement_spec_for(*, cik: str, fiscal_year: int) -> CashFlowStatementSpec:
    normalized_cik = cik.zfill(10)
    try:
        return STATEMENT_SPECS[(normalized_cik, fiscal_year)]
    except KeyError:
        raise CashFlowStatementUnavailableError(
            "Cash flow statement profile for "
            f"CIK {normalized_cik} FY{fiscal_year} is unavailable."
        ) from None


def _validate_filing_facts(
    filing_facts: dict[str, Any] | None,
    *,
    expected: FilingDataFile,
    context: FactContext,
    cik: str,
) -> None:
    """The data file must be the same filing the Company Facts lines came from."""
    if (
        filing_facts is None
        or context.accession != expected.accession
        or filing_facts.get("cik") != cik.zfill(10)
        or filing_facts.get("form") != context.form
        or filing_facts.get("fiscalYear") != context.fiscal_year
        or filing_facts.get("fiscalPeriod") != "FY"
        or filing_facts.get("periodEnd") != context.end_date.isoformat()
    ):
        raise CashFlowStatementUnavailableError(
            "The filing's own data file does not match the selected cash flow filing."
        )


def _extract_filing_line(
    filing_facts: dict[str, Any] | None,
    spec: LineSpec,
    context: FactContext,
) -> CashFlowStatementLine:
    raw_facts = ((filing_facts or {}).get("facts") or {}).get(spec.taxonomy_tag, [])
    values = {
        raw["val"]
        for raw in raw_facts
        if raw["start"] == context.start_date.isoformat()
        and raw["end"] == context.end_date.isoformat()
    }
    if len(values) != 1:
        raise CashFlowStatementUnavailableError(
            f"{spec.taxonomy_tag} needs exactly one value for the selected cash flow period."
        )
    return CashFlowStatementLine(
        id=spec.id,
        taxonomy=spec.taxonomy,
        taxonomyTag=spec.taxonomy_tag,
        taxonomyLabel=spec.taxonomy_tag,
        value=next(iter(values)) * spec.cash_effect_multiplier,
        role=spec.role,
    )


def _extract_line(
    company_facts: dict[str, Any],
    spec: LineSpec,
    context: FactContext,
) -> CashFlowStatementLine:
    raw_facts, taxonomy_label = _facts_for_tag(company_facts, spec.taxonomy_tag)
    source_value = _value_for_context(
        raw_facts,
        expected_context=context,
        taxonomy_tag=spec.taxonomy_tag,
    )
    return CashFlowStatementLine(
        id=spec.id,
        taxonomyTag=spec.taxonomy_tag,
        taxonomyLabel=taxonomy_label,
        value=source_value * spec.cash_effect_multiplier,
        role=spec.role,
    )


def _facts_for_tag(
    company_facts: dict[str, Any], taxonomy_tag: str
) -> tuple[list[dict[str, Any]], str]:
    try:
        concept = company_facts["facts"]["us-gaap"][taxonomy_tag]
        facts = concept["units"]["USD"]
    except (KeyError, TypeError):
        raise CashFlowStatementUnavailableError(
            f"Required annual USD fact {taxonomy_tag} is unavailable."
        ) from None
    if not isinstance(facts, list):
        raise CashFlowStatementUnavailableError(
            f"Required annual USD fact {taxonomy_tag} is unavailable."
        )
    label = concept.get("label")
    return facts, label.strip() if isinstance(label, str) and label.strip() else taxonomy_tag


def _select_anchor(
    raw_facts: list[dict[str, Any]], *, fiscal_year: int
) -> NormalizedFact:
    by_context: dict[FactContext, set[int]] = {}
    for raw in raw_facts:
        candidate = _normalize_annual_fact(raw)
        if candidate is None or candidate.context.fiscal_year != fiscal_year:
            continue
        by_context.setdefault(candidate.context, set()).add(candidate.value)
    if any(len(values) > 1 for values in by_context.values()):
        raise CashFlowStatementUnavailableError(
            "Operating cash flow contains conflicting values for the same SEC context."
        )
    candidates = [
        NormalizedFact(context=context, value=next(iter(values)))
        for context, values in by_context.items()
    ]
    if not candidates:
        raise CashFlowStatementUnavailableError(
            f"No complete FY{fiscal_year} annual cash flow context was found."
        )
    return max(
        candidates,
        key=lambda candidate: (
            candidate.context.end_date,
            candidate.context.filed_at,
            candidate.context.form == "10-K/A",
            candidate.context.accession,
        ),
    )


def _value_for_context(
    raw_facts: list[dict[str, Any]],
    *,
    expected_context: FactContext,
    taxonomy_tag: str,
) -> int:
    values = {
        candidate.value
        for raw in raw_facts
        if (candidate := _normalize_annual_fact(raw)) is not None
        and candidate.context == expected_context
    }
    if not values:
        raise CashFlowStatementUnavailableError(
            f"{taxonomy_tag} does not match the selected cash flow filing context."
        )
    if len(values) > 1:
        raise CashFlowStatementUnavailableError(
            f"{taxonomy_tag} contains conflicting values for the selected SEC context."
        )
    return next(iter(values))


def _instant_value_for_context(
    raw_facts: list[dict[str, Any]],
    *,
    expected_context: FactContext,
    expected_date: date,
    taxonomy_tag: str,
) -> int:
    values: set[int] = set()
    for raw in raw_facts:
        if (
            raw.get("form") not in ANNUAL_FORMS
            or raw.get("fp") != "FY"
            or raw.get("accn") != expected_context.accession
            or raw.get("form") != expected_context.form
            or raw.get("filed") != expected_context.filed_at.isoformat()
        ):
            continue
        try:
            fiscal_year = int(raw["fy"])
            fact_date = date.fromisoformat(raw["end"])
            value = raw["val"]
        except (KeyError, TypeError, ValueError):
            continue
        if (
            fiscal_year != expected_context.fiscal_year
            or fact_date != expected_date
            or isinstance(value, bool)
            or not isinstance(value, (int, float))
            or not math.isfinite(value)
        ):
            continue
        values.add(round(value))

    if not values:
        raise CashFlowStatementUnavailableError(
            f"{taxonomy_tag} does not match the selected cash flow filing context."
        )
    if len(values) > 1:
        raise CashFlowStatementUnavailableError(
            f"{taxonomy_tag} contains conflicting values for the selected SEC context."
        )
    return next(iter(values))


def _normalize_annual_fact(raw: dict[str, Any]) -> NormalizedFact | None:
    if raw.get("form") not in ANNUAL_FORMS or raw.get("fp") != "FY":
        return None
    try:
        context = FactContext(
            fiscal_year=int(raw["fy"]),
            start_date=date.fromisoformat(raw["start"]),
            end_date=date.fromisoformat(raw["end"]),
            form=str(raw["form"]),
            filed_at=date.fromisoformat(raw["filed"]),
            accession=str(raw["accn"]),
        )
        value = raw["val"]
    except (KeyError, TypeError, ValueError):
        return None
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    if not math.isfinite(value):
        return None
    if not MIN_ANNUAL_DAYS <= (context.end_date - context.start_date).days <= MAX_ANNUAL_DAYS:
        return None
    return NormalizedFact(context=context, value=round(value))


def _validate_statement(
    sections: list[CashFlowSection], cash_movement: CashMovement
) -> None:
    for section in sections:
        if sum(line.value for line in section.lines[:-1]) != section.lines[-1].value:
            raise CashFlowStatementUnavailableError(
                f"{section.id.title()} section lines must reconcile exactly to the reported total."
            )

    exchange_rates = cash_movement.exchange_rate_effect
    if (
        sum(section.lines[-1].value for section in sections)
        + (exchange_rates.value if exchange_rates else 0)
        != cash_movement.net_change.value
    ):
        raise CashFlowStatementUnavailableError(
            "Cash flow activity totals must reconcile exactly to the reported net change in cash."
        )
    if (
        cash_movement.beginning_cash.value + cash_movement.net_change.value
        != cash_movement.ending_cash.value
    ):
        raise CashFlowStatementUnavailableError(
            "Reported beginning cash plus net change must reconcile exactly to ending cash."
        )
