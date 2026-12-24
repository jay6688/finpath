"""The web unit tests read Apple's and Microsoft's API answers from saved
snapshots. This keeps each snapshot equal to what the real API returns for the reviewed SEC fixture, so
its numbers can never be typed or changed by hand.

After a reviewed year is added, rebuild the files from `apps/api`:

    python -m tests.test_web_snapshot
"""

import asyncio
import json
from pathlib import Path

import pytest

from app.domain.company_registry import require_supported_company
from app.domain.company_service import CompanyOverviewService
from tests.fixture_loader import FixtureSecDataSource


WEB_TESTS = Path(__file__).parents[2] / "web" / "tests"
SNAPSHOTS = {
    "AAPL": WEB_TESTS / "aapl-api-snapshot.json",
    "MSFT": WEB_TESTS / "msft-api-snapshot.json",
}


async def _build(ticker: str) -> dict:
    service = CompanyOverviewService(FixtureSecDataSource())
    year = require_supported_company(ticker).reviewed_fiscal_year
    answers = {
        "overview": await service.get_overview(ticker),
        "incomeStatement": await service.get_income_statement(ticker, year),
        "cashFlowStatement": await service.get_cash_flow_statement(ticker, year),
        "balanceSheet": await service.get_balance_sheet(ticker, year),
        "earningsPerShare": await service.get_earnings_per_share(ticker, year),
        "sharesOutstanding": await service.get_shares_outstanding(ticker, year),
    }
    return {
        name: answer.model_dump(mode="json", by_alias=True)
        for name, answer in answers.items()
    }


@pytest.mark.parametrize("ticker", SNAPSHOTS)
def test_web_snapshot_is_exactly_what_the_api_returns(ticker: str) -> None:
    saved = json.loads(SNAPSHOTS[ticker].read_text(encoding="utf-8"))
    assert saved == asyncio.run(_build(ticker))


if __name__ == "__main__":
    for ticker, path in SNAPSHOTS.items():
        path.write_text(
            json.dumps(asyncio.run(_build(ticker)), indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
            newline="\n",
        )
