import asyncio
from dataclasses import replace
from decimal import Decimal

import pytest

from app.domain.balance_sheet import BalanceSheetUnavailableError
from app.domain.cash_flow_statement import CashFlowStatementUnavailableError
from app.domain.company_service import CompanyNotFoundError, CompanyOverviewService
from app.domain.earnings_per_share import EarningsPerShareUnavailableError
from app.domain.income_statement import IncomeStatementUnavailableError
from app.domain.revenue import RevenueUnavailableError
from app.domain.shares_outstanding import SharesOutstandingUnavailableError
from tests.fixture_loader import FixtureSecDataSource


class FactsWithCik(FixtureSecDataSource):
    """Apple's real figures under another `cik`, or under none."""

    def __init__(self, cik: object) -> None:
        self.cik = cik

    async def get_company_facts(self, cik: str):
        facts = await super().get_company_facts(cik)
        return replace(facts, payload={**facts.payload, "cik": self.cik})


@pytest.mark.parametrize(
    ("statement", "error"),
    [
        ("overview", RevenueUnavailableError),
        ("income_statement", IncomeStatementUnavailableError),
        ("cash_flow_statement", CashFlowStatementUnavailableError),
        ("balance_sheet", BalanceSheetUnavailableError),
        ("earnings_per_share", EarningsPerShareUnavailableError),
        ("shares_outstanding", SharesOutstandingUnavailableError),
    ],
)
def test_every_statement_refuses_a_company_facts_file_of_another_company(
    statement, error
) -> None:
    def read(sec: FixtureSecDataSource):
        years = () if statement == "overview" else (2026,)
        service = CompanyOverviewService(sec)
        return asyncio.run(getattr(service, f"get_{statement}")("AAPL", *years))

    assert read(FactsWithCik(320193)).company.cik == "0000320193"
    with pytest.raises(error, match="does not match the reviewed company CIK"):
        read(FactsWithCik(789019))
    with pytest.raises(error, match="does not contain a valid company CIK"):
        read(FactsWithCik(None))


def test_a_company_outside_the_registry_is_not_found() -> None:
    with pytest.raises(CompanyNotFoundError):
        asyncio.run(CompanyOverviewService(FixtureSecDataSource()).get_overview("TSLA"))


def test_fixture_pipeline_produces_serializable_aapl_api_response() -> None:
    service = CompanyOverviewService(FixtureSecDataSource())

    response = asyncio.run(service.get_overview("aapl"))
    payload = response.model_dump(mode="json", by_alias=True)

    assert payload["company"] == {
        "ticker": "AAPL",
        "name": "Apple Inc.",
        "cik": "0000320193",
    }
    assert payload["series"][-1]["value"] == 478_834_000_000
    assert payload["dataStatus"] == {
        "state": "cached",
        "retrievedAt": "2026-08-19T00:00:00Z",
    }


def test_fixture_pipeline_produces_serializable_aapl_income_statement() -> None:
    service = CompanyOverviewService(FixtureSecDataSource())

    response = asyncio.run(service.get_income_statement("aapl", 2025))
    payload = response.model_dump(mode="json", by_alias=True)

    assert payload["statement"]["lines"][5] == {
        "id": "other-income-expense-net",
        "taxonomyTag": "NonoperatingIncomeExpense",
        "taxonomyLabel": "Nonoperating Income (Expense)",
        "value": -321_000_000,
        "role": "signed-adjustment",
    }
    assert payload["statement"]["lines"][-1]["value"] == 112_010_000_000


def test_fixture_pipeline_produces_serializable_aapl_cash_flow_statement() -> None:
    service = CompanyOverviewService(FixtureSecDataSource())

    response = asyncio.run(service.get_cash_flow_statement("aapl", 2025))
    payload = response.model_dump(mode="json", by_alias=True)

    operating_lines = payload["statement"]["sections"][0]["lines"]
    assert operating_lines[0]["id"] == "net-income"
    assert operating_lines[0]["value"] == 112_010_000_000
    assert operating_lines[-1] == {
        "id": "cash-generated-by-operating-activities",
        "taxonomy": "us-gaap",
        "taxonomyTag": "NetCashProvidedByUsedInOperatingActivities",
        "taxonomyLabel": "Net Cash Provided by (Used in) Operating Activities",
        "value": 111_482_000_000,
        "role": "final-total",
    }


def test_fixture_pipeline_returns_reviewed_microsoft_and_walmart_revenue() -> None:
    service = CompanyOverviewService(FixtureSecDataSource())

    microsoft = asyncio.run(service.get_overview("msft"))
    walmart = asyncio.run(service.get_overview("wmt"))

    assert microsoft.company.name == "Microsoft Corporation"
    assert microsoft.series[-1].value == 331_839_000_000
    assert microsoft.series[-1].accession == "0001193125-26-323660"
    assert walmart.company.name == "Walmart Inc."
    assert walmart.metric.taxonomy_tag == "Revenues"
    assert walmart.series[-1].value == 713_163_000_000


def test_microsoft_income_statement_uses_an_explicit_reviewed_profile() -> None:
    service = CompanyOverviewService(FixtureSecDataSource())

    response = asyncio.run(service.get_income_statement("MSFT", 2026))

    assert response.statement.accession == "0001193125-26-323660"
    assert response.statement.lines[0].value == 331_839_000_000
    assert response.statement.lines[-1].value == 133_749_000_000


def test_walmart_income_statement_fails_as_unreviewed() -> None:
    service = CompanyOverviewService(FixtureSecDataSource())

    try:
        asyncio.run(service.get_income_statement("WMT", 2026))
    except IncomeStatementUnavailableError as error:
        assert "profile" in str(error).lower()
    else:
        raise AssertionError("Walmart must not inherit Apple income-statement rules")


def test_fixture_pipeline_produces_reviewed_eps_for_all_three_companies() -> None:
    service = CompanyOverviewService(FixtureSecDataSource())

    apple = asyncio.run(service.get_earnings_per_share("AAPL", 2025))
    microsoft = asyncio.run(service.get_earnings_per_share("MSFT", 2026))
    walmart = asyncio.run(service.get_earnings_per_share("WMT", 2026))

    assert apple.statement.basic_eps.value == Decimal("7.49")
    assert microsoft.statement.diluted_eps.value == Decimal("17.95")
    assert walmart.statement.earnings_numerator.value == 21_893_000_000
    assert walmart.statement.basic_verification.matches_reported is True


class FactsMustNotBeFetched(FixtureSecDataSource):
    async def get_company_facts(self, cik: str):
        raise AssertionError("Unreviewed years must fail before fetching SEC facts")


def test_unreviewed_years_fail_before_fetching_company_facts() -> None:
    service = CompanyOverviewService(FactsMustNotBeFetched())

    for fiscal_year in (2023, 2027):
        try:
            asyncio.run(service.get_income_statement("AAPL", fiscal_year))
        except IncomeStatementUnavailableError as error:
            assert f"FY{fiscal_year} is unavailable" in str(error)
        else:
            raise AssertionError(f"FY{fiscal_year} must not be served")


def test_reviewed_fy2024_statements_come_from_the_fy2024_filing() -> None:
    service = CompanyOverviewService(FixtureSecDataSource())

    income = asyncio.run(service.get_income_statement("aapl", 2024))
    cash_flow = asyncio.run(service.get_cash_flow_statement("aapl", 2024))

    assert income.statement.accession == "0000320193-24-000123"
    assert income.statement.lines[-1].value == 93_736_000_000
    assert cash_flow.statement.accession == "0000320193-24-000123"
    assert cash_flow.statement.sections[0].lines[0].value == 93_736_000_000
