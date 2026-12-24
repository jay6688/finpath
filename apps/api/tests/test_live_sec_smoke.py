import asyncio
from datetime import datetime, timezone
import os

import pytest

from app.cache.sqlite_cache import SqliteJsonCache
from app.core.settings import Settings
from app.domain.company_service import CompanyOverviewService
from app.schemas.company import DataState
from app.services.sec.client import SecClient


@pytest.mark.live
def test_live_aapl_sec_pipeline_when_explicitly_enabled(tmp_path) -> None:
    if os.getenv("FINPATH_RUN_LIVE_SEC_TEST") != "1":
        pytest.skip("Set FINPATH_RUN_LIVE_SEC_TEST=1 to enable real SEC requests.")

    settings = Settings.from_project_environment()
    if not settings.sec_user_agent:
        pytest.skip("SEC_USER_AGENT is required for the optional live smoke test.")

    live_settings = Settings(
        sec_user_agent=settings.sec_user_agent,
        sec_requests_per_second=settings.sec_requests_per_second,
        sec_company_facts_ttl_seconds=settings.sec_company_facts_ttl_seconds,
        sec_ticker_map_ttl_seconds=settings.sec_ticker_map_ttl_seconds,
        sec_stale_if_error_seconds=settings.sec_stale_if_error_seconds,
        sec_cache_path=tmp_path / "live-sec-cache.sqlite3",
    )
    service = CompanyOverviewService(
        SecClient(live_settings, SqliteJsonCache(live_settings.sec_cache_path))
    )

    request_started_at = datetime.now(timezone.utc)
    response = asyncio.run(service.get_overview("AAPL"))
    request_finished_at = datetime.now(timezone.utc)
    latest = response.series[-1]

    assert response.company.cik == "0000320193"
    assert latest.fiscal_year == 2026
    assert latest.start_date.isoformat() == "2025-09-28"
    assert latest.end_date.isoformat() == "2026-09-26"
    assert latest.value == 478_834_000_000
    assert latest.form == "10-K"
    assert latest.filed_at.isoformat() == "2026-11-03"
    assert latest.accession == "0000320193-26-000026"
    assert str(latest.source_url) == (
        "https://www.sec.gov/Archives/edgar/data/320193/"
        "000032019326000026/0000320193-26-000026-index.htm"
    )
    assert response.data_status.state == DataState.LIVE
    assert (
        request_started_at
        <= response.data_status.retrieved_at
        <= request_finished_at
    )

    income_response = asyncio.run(service.get_income_statement("AAPL", 2026))
    statement = income_response.statement
    line_values = {line.id: line.value for line in statement.lines}

    assert statement.start_date.isoformat() == "2025-09-28"
    assert statement.end_date.isoformat() == "2026-09-26"
    assert statement.form == "10-K"
    assert statement.filed_at.isoformat() == "2026-11-03"
    assert statement.accession == "0000320193-26-000026"
    assert str(statement.source_url) == str(latest.source_url)
    assert line_values == {
        "total-net-sales": 478_834_000_000,
        "total-cost-of-sales": 245_232_000_000,
        "gross-margin": 233_602_000_000,
        "total-operating-expenses": 75_539_000_000,
        "operating-income": 158_063_000_000,
        "other-income-expense-net": 1_174_000_000,
        "income-before-income-taxes": 159_237_000_000,
        "income-tax-provision": 27_062_000_000,
        "net-income": 132_175_000_000,
    }
    assert income_response.data_status.state == DataState.CACHED
    assert income_response.data_status.retrieved_at == response.data_status.retrieved_at

    cash_flow_response = asyncio.run(
        service.get_cash_flow_statement("AAPL", 2026)
    )
    cash_flow = cash_flow_response.statement
    cash_flow_values = {line.id: line.value for line in cash_flow.lines}

    assert cash_flow.start_date.isoformat() == "2025-09-28"
    assert cash_flow.end_date.isoformat() == "2026-09-26"
    assert cash_flow.form == "10-K"
    assert cash_flow.filed_at.isoformat() == "2026-11-03"
    assert cash_flow.accession == "0000320193-26-000026"
    assert str(cash_flow.source_url) == str(latest.source_url)
    assert cash_flow_values == {
        "net-income": 132_175_000_000,
        "depreciation-and-amortization": 13_423_000_000,
        "share-based-compensation-expense": 13_789_000_000,
        "other": 568_000_000,
        "accounts-receivable-net": -3_994_000_000,
        "vendor-non-trade-receivables": -6_716_000_000,
        "inventories": -8_905_000_000,
        "other-current-and-non-current-assets": -21_117_000_000,
        "accounts-payable": 12_171_000_000,
        "other-current-and-non-current-liabilities": 13_703_000_000,
        "cash-generated-by-operating-activities": 145_097_000_000,
    }
    assert cash_flow_response.data_status.state == DataState.CACHED
    assert cash_flow_response.data_status.retrieved_at == response.data_status.retrieved_at
