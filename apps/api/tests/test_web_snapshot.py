"""The web unit tests read Apple's API answers from a saved snapshot. This keeps
the snapshot equal to what the real API returns for the reviewed SEC fixture, so
its numbers can never be typed or changed by hand.

After a reviewed year is added, rebuild the file from `apps/api`:

    python -m tests.test_web_snapshot
"""

import asyncio
import json
from pathlib import Path

from app.domain.company_registry import require_supported_company
from app.domain.company_service import CompanyOverviewService
from tests.fixture_loader import FixtureSecDataSource


SNAPSHOT = Path(__file__).parents[2] / "web" / "tests" / "aapl-api-snapshot.json"


async def _build() -> dict:
    service = CompanyOverviewService(FixtureSecDataSource())
    year = require_supported_company("AAPL").reviewed_fiscal_year
    answers = {
        "overview": await service.get_overview("AAPL"),
        "incomeStatement": await service.get_income_statement("AAPL", year),
        "cashFlowStatement": await service.get_cash_flow_statement("AAPL", year),
        "balanceSheet": await service.get_balance_sheet("AAPL", year),
        "earningsPerShare": await service.get_earnings_per_share("AAPL", year),
        "sharesOutstanding": await service.get_shares_outstanding("AAPL", year),
    }
    return {
        name: answer.model_dump(mode="json", by_alias=True)
        for name, answer in answers.items()
    }


def test_web_snapshot_is_exactly_what_the_api_returns() -> None:
    assert json.loads(SNAPSHOT.read_text(encoding="utf-8")) == asyncio.run(_build())


if __name__ == "__main__":
    SNAPSHOT.write_text(
        json.dumps(asyncio.run(_build()), indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
        newline="\n",
    )
