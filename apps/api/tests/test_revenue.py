from app.domain.revenue import extract_annual_revenue
from app.domain.company_registry import require_supported_company
from tests.fixture_loader import load_sec_fixture


def test_extracts_five_years_and_preserves_aapl_golden_provenance() -> None:
    series = extract_annual_revenue(
        load_sec_fixture("aapl_companyfacts.json"),
        cik="0000320193",
        profile=require_supported_company("AAPL").revenue_profile,
    )

    assert series.taxonomy_tag == (
        "RevenueFromContractWithCustomerExcludingAssessedTax"
    )
    assert len(series.facts) == 5

    latest = series.facts[-1].model_dump(mode="json", by_alias=True)
    assert latest == {
        "fiscalYear": 2025,
        "startDate": "2024-09-29",
        "endDate": "2025-09-27",
        "value": 416_161_000_000,
        "form": "10-K",
        "filedAt": "2025-10-31",
        "accession": "0000320193-25-000079",
        "sourceUrl": (
            "https://www.sec.gov/Archives/edgar/data/320193/"
            "000032019325000079/0000320193-25-000079-index.htm"
        ),
    }


def test_deduplicates_comparatives_and_ignores_non_annual_facts() -> None:
    series = extract_annual_revenue(
        load_sec_fixture("aapl_companyfacts.json"),
        cik="320193",
        profile=require_supported_company("AAPL").revenue_profile,
    )

    assert [fact.fiscal_year for fact in series.facts] == [
        2021,
        2022,
        2023,
        2024,
        2025,
    ]
    assert [fact.value for fact in series.facts] == [
        365_817_000_000,
        394_328_000_000,
        383_285_000_000,
        391_035_000_000,
        416_161_000_000,
    ]
    assert series.facts[2].filed_at.isoformat() == "2025-10-31"
    assert series.facts[2].accession == "0000320193-25-000079"


def test_microsoft_uses_the_reviewed_fy2026_revenue_record() -> None:
    series = extract_annual_revenue(
        load_sec_fixture("msft_companyfacts.json"),
        cik="0000789019",
        profile=require_supported_company("MSFT").revenue_profile,
    )

    assert [fact.fiscal_year for fact in series.facts] == [2022, 2023, 2024, 2025, 2026]
    assert series.facts[-1].value == 331_839_000_000
    assert series.facts[-1].accession == "0001193125-26-323660"


def test_walmart_profile_selects_total_revenues_instead_of_net_sales() -> None:
    series = extract_annual_revenue(
        load_sec_fixture("wmt_companyfacts.json"),
        cik="0000104169",
        profile=require_supported_company("WMT").revenue_profile,
    )

    assert series.taxonomy_tag == "Revenues"
    assert series.facts[-1].value == 713_163_000_000
    assert series.facts[-1].accession == "0000104169-26-000055"


def _with_later_apple_10k(payload: dict) -> dict:
    """Adds a later 10-K the way SEC company facts reports one: a new fiscal
    year plus restated comparatives for earlier years. Values are synthetic
    and deliberately different so any leak into the reviewed series shows."""
    facts = payload["facts"]["us-gaap"][
        "RevenueFromContractWithCustomerExcludingAssessedTax"
    ]["units"]["USD"]
    later = {"form": "10-K", "fp": "FY", "fy": 2026, "filed": "2026-11-03", "accn": "0000320193-26-000026"}
    facts.extend(
        [
            {**later, "start": "2025-09-28", "end": "2026-09-26", "val": 999_000_000_001},
            {**later, "start": "2024-09-29", "end": "2025-09-27", "val": 999_000_000_002},
            {**later, "start": "2023-10-01", "end": "2024-09-28", "val": 999_000_000_003},
        ]
    )
    return payload


def test_a_later_10k_does_not_replace_the_reviewed_series() -> None:
    series = extract_annual_revenue(
        _with_later_apple_10k(load_sec_fixture("aapl_companyfacts.json")),
        cik="0000320193",
        profile=require_supported_company("AAPL").revenue_profile,
    )

    # Same five years, same values and same filings as before the later 10-K.
    assert [fact.fiscal_year for fact in series.facts] == [2021, 2022, 2023, 2024, 2025]
    assert [fact.value for fact in series.facts] == [
        365_817_000_000,
        394_328_000_000,
        383_285_000_000,
        391_035_000_000,
        416_161_000_000,
    ]
    assert series.facts[-1].accession == "0000320193-25-000079"
    assert all(fact.accession != "0000320193-26-000026" for fact in series.facts)
    # The later filing is reported, not used.
    assert series.newer_annual_filing is not None
    assert series.newer_annual_filing.filed_at.isoformat() == "2026-11-03"
    assert series.newer_annual_filing.accession == "0000320193-26-000026"


def test_no_newer_filing_is_flagged_when_the_reviewed_filing_is_latest() -> None:
    series = extract_annual_revenue(
        load_sec_fixture("aapl_companyfacts.json"),
        cik="0000320193",
        profile=require_supported_company("AAPL").revenue_profile,
    )

    assert series.newer_annual_filing is None


def test_the_reviewed_record_must_still_exist_after_a_later_10k() -> None:
    payload = _with_later_apple_10k(load_sec_fixture("aapl_companyfacts.json"))
    facts = payload["facts"]["us-gaap"][
        "RevenueFromContractWithCustomerExcludingAssessedTax"
    ]["units"]["USD"]
    # If the reviewed filing's own fact disappeared, nothing may stand in for it.
    facts[:] = [fact for fact in facts if fact.get("accn") != "0000320193-25-000079"]

    try:
        extract_annual_revenue(
            payload,
            cik="0000320193",
            profile=require_supported_company("AAPL").revenue_profile,
        )
    except ValueError as error:
        assert "unavailable" in str(error)
    else:
        raise AssertionError("expected the series to fail closed")
