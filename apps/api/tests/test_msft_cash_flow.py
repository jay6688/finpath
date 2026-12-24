"""Microsoft's FY2026 cash flow: every row against the filed statement, the
exact reconciliation with the exchange-rate line, and the ways it must fail."""

import asyncio
from copy import deepcopy
import json
from pathlib import Path

import pytest

from app.domain.cash_flow_statement import (
    CashFlowStatementUnavailableError,
    extract_cash_flow_statement,
)
from app.domain.company_service import CompanyOverviewService
from app.schemas.company import DataState
from app.services.sec.client import SecPayload
from app.services.sec.filing_xbrl import FilingXbrlError, parse_filing_facts
from tests.fixture_loader import FixtureSecDataSource


FIXTURES = Path(__file__).parent / "fixtures" / "sec"
CIK = "0000789019"
NAMESPACE = "http://www.microsoft.com/20260630"
XML = (FIXTURES / "msft_fy2026_filing_xbrl.xml").read_bytes()
FACTS = json.loads((FIXTURES / "msft_companyfacts.json").read_text(encoding="utf-8"))
OWN_TAGS = {
    "DepreciationAmortizationAndOther",
    "GainLossOnInvestmentsAndDerivativeInstruments",
    "AcquisitionsNetOfCashAcquiredAndPurchasesOfIntangibleAndOtherAssets",
    "ProceedsFromInvestments",
}

# The printed statement (USD millions), 10-K 0001193125-26-323660, page 53.
PRINTED = {
    "operating": [
        133_749, 38_534, 12_405, -11_047, 14_189, -12_737, -461, -2_627,
        -3_964, 5_268, 9_361, -1_875, 6_847, -4_707, 182_935,
    ],
    "investing": [-115_948, -1_743, -58_351, 34_605, 21_798, -19_861, -139_500],
    "financing": [0, 0, -3_000, 2_009, -22_271, -26_445, -2_839, -52_546],
}


def _extract(facts=None, filing=None):
    return extract_cash_flow_statement(
        FACTS if facts is None else facts,
        cik=CIK,
        fiscal_year=2026,
        filing_facts=parse_filing_facts(XML, namespace=NAMESPACE)
        if filing is None
        else filing,
    )


def test_every_row_matches_the_filed_statement() -> None:
    statement = _extract()

    assert statement.accession == "0001193125-26-323660"
    assert statement.start_date.isoformat() == "2025-07-01"
    assert statement.end_date.isoformat() == "2026-06-30"
    assert {
        section.id: [line.value for line in section.lines]
        for section in statement.sections
    } == {
        section: [value * 1_000_000 for value in values]
        for section, values in PRINTED.items()
    }


def test_exchange_rates_complete_the_reconciliation_exactly() -> None:
    statement = _extract()
    movement = statement.cash_movement
    activities = sum(section.lines[-1].value for section in statement.sections)

    assert activities == -9_111_000_000
    assert movement.exchange_rate_effect is not None
    assert movement.exchange_rate_effect.value == -196_000_000
    assert activities + movement.exchange_rate_effect.value == movement.net_change.value
    assert movement.net_change.value == -9_307_000_000
    assert movement.beginning_cash.value == 30_242_000_000
    assert movement.ending_cash.value == 20_935_000_000


def test_own_tags_are_marked_as_microsofts_taxonomy() -> None:
    own = {
        line.taxonomy_tag
        for section in _extract().sections
        for line in section.lines
        if line.taxonomy == "msft"
    }
    assert own == OWN_TAGS
    assert not own & FACTS["facts"]["us-gaap"].keys()


@pytest.mark.parametrize("tag", sorted(OWN_TAGS))
def test_a_missing_own_tag_makes_the_statement_unavailable(tag: str) -> None:
    filing = parse_filing_facts(XML, namespace=NAMESPACE)
    del filing["facts"][tag]
    with pytest.raises(CashFlowStatementUnavailableError, match=tag):
        _extract(filing=filing)


@pytest.mark.parametrize(
    ("key", "value"),
    [
        ("cik", "0000320193"),
        ("form", "10-Q"),
        ("fiscalYear", 2025),
        ("fiscalPeriod", "Q4"),
        ("periodEnd", "2025-06-30"),
    ],
)
def test_the_data_file_must_be_the_same_filing(key: str, value: object) -> None:
    filing = parse_filing_facts(XML, namespace=NAMESPACE) | {key: value}
    with pytest.raises(CashFlowStatementUnavailableError, match="does not match"):
        _extract(filing=filing)


def test_missing_filing_facts_are_unavailable_not_zero() -> None:
    with pytest.raises(CashFlowStatementUnavailableError):
        extract_cash_flow_statement(FACTS, cik=CIK, fiscal_year=2026)


def test_conflicting_own_tag_values_fail() -> None:
    filing = parse_filing_facts(XML, namespace=NAMESPACE)
    rows = filing["facts"]["ProceedsFromInvestments"]
    current = next(row for row in rows if row["end"] == "2026-06-30")
    rows.append(current | {"val": current["val"] + 1})
    with pytest.raises(CashFlowStatementUnavailableError, match="exactly one value"):
        _extract(filing=filing)


@pytest.mark.parametrize("change", ["missing", "off-by-a-million"])
def test_exchange_rate_line_is_required_and_must_reconcile(change: str) -> None:
    facts = deepcopy(FACTS)
    gaap = facts["facts"]["us-gaap"]
    tag = next(name for name in gaap if name.startswith("EffectOfExchangeRate"))
    if change == "missing":
        del gaap[tag]
    else:
        for row in gaap[tag]["units"]["USD"]:
            row["val"] += 1_000_000
    with pytest.raises(CashFlowStatementUnavailableError):
        _extract(facts=facts)


def test_parser_keeps_whole_company_usd_facts_only() -> None:
    parsed = parse_filing_facts(XML, namespace=NAMESPACE)
    assert parsed["cik"] == CIK
    assert (parsed["form"], parsed["fiscalYear"], parsed["fiscalPeriod"]) == (
        "10-K",
        2026,
        "FY",
    )
    assert parsed["facts"].keys() == OWN_TAGS
    assert all(len(rows) == 3 for rows in parsed["facts"].values())

    # Move one real fact to the real segment context: it must drop out.
    text = XML.decode()
    segment = next(
        block.split('id="')[1].split('"')[0]
        for block in text.split("<context ")[1:]
        if "<segment>" in block
    )
    start = text.index("<msft:ProceedsFromInvestments")
    whole = text[start:].split('contextRef="')[1].split('"')[0]
    moved = text[:start] + text[start:].replace(whole, segment, 1)
    rows = parse_filing_facts(moved.encode(), namespace=NAMESPACE)["facts"]
    assert len(rows["ProceedsFromInvestments"]) == 2


@pytest.mark.parametrize("xml", [b"<html>", b"<!DOCTYPE x><x/>", b"<xbrl/>"])
def test_parser_rejects_anything_but_a_filing(xml: bytes) -> None:
    with pytest.raises(FilingXbrlError):
        parse_filing_facts(xml, namespace=NAMESPACE)


def test_stale_filing_data_is_reported_as_stale() -> None:
    class StaleFiling(FixtureSecDataSource):
        async def get_filing_facts(self, *args):
            payload = await super().get_filing_facts(*args)
            return SecPayload(payload.payload, DataState.STALE, payload.retrieved_at)

    fresh = CompanyOverviewService(FixtureSecDataSource())
    stale = CompanyOverviewService(StaleFiling())
    assert (
        asyncio.run(fresh.get_cash_flow_statement("MSFT", 2026)).data_status.state
        == DataState.CACHED
    )
    assert (
        asyncio.run(stale.get_cash_flow_statement("MSFT", 2026)).data_status.state
        == DataState.STALE
    )
