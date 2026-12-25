"""What FinPath asks of SEC on an empty cache, and what it does when SEC says 429.

SEC is a fake transport and time is a fake clock: nothing here uses the network
or really waits.
"""

import asyncio
from collections import Counter
from datetime import datetime, timedelta, timezone
from email.utils import format_datetime
from pathlib import Path

import httpx
import pytest

from app.api.dependencies import get_company_service
from app.cache.sqlite_cache import SqliteJsonCache
from app.core.settings import Settings
from app.domain.company_service import CompanyOverviewService
from app.main import app
from app.schemas.company import DataState
from app.services.sec.client import SecClient, SecUpstreamError


NOW = datetime(2026, 12, 25, tzinfo=timezone.utc)
FIXTURES = Path(__file__).parent / "fixtures/sec"
SEC_FILES = {
    "CIK0000320193.json": FIXTURES / "aapl_companyfacts.json",
    "CIK0000789019.json": FIXTURES / "msft_companyfacts.json",
    "msft-20260630_htm.xml": FIXTURES / "msft_fy2026_filing_xbrl.xml",
}
APPLE = "0000320193"
APPLE_FILE = "CIK0000320193.json"
OK = httpx.Response(200)


def too_many(retry_after: str | None = None) -> httpx.Response:
    return httpx.Response(
        429, headers={} if retry_after is None else {"Retry-After": retry_after}
    )


class FakeSec:
    """Answers with `answers` first (OK means the real file), then with the file."""

    def __init__(self, tmp_path: Path, *answers: httpx.Response) -> None:
        self.answers = list(answers)
        self.asked: list[str] = []
        self.asked_at: list[float] = []
        self.seconds = 0.0
        self.gate: asyncio.Event | None = None
        self.cache = SqliteJsonCache(tmp_path / "cache.sqlite3")
        self.client = SecClient(
            Settings(
                sec_user_agent="FinPath tests test@example.invalid",
                sec_requests_per_second=2.0,
                sec_company_facts_ttl_seconds=6 * 60 * 60,
                sec_stale_if_error_seconds=7 * 24 * 60 * 60,
                sec_cache_path=self.cache.path,
            ),
            self.cache,
            clock=lambda: NOW + timedelta(seconds=self.seconds),
            monotonic=lambda: self.seconds,
            sleep=self.sleep,
            jitter=lambda: 0.25,
            transport=httpx.MockTransport(self.answer),
        )

    async def sleep(self, seconds: float) -> None:
        self.seconds += seconds
        await asyncio.sleep(0)

    async def answer(self, request: httpx.Request) -> httpx.Response:
        name = request.url.path.rsplit("/", 1)[-1]
        self.asked.append(name)
        self.asked_at.append(self.seconds)
        if self.gate:
            await self.gate.wait()
        answer = self.answers.pop(0) if self.answers else OK
        if answer is not OK:
            return answer
        return httpx.Response(200, content=SEC_FILES[name].read_bytes())

    async def waiting(self, count: int = 1) -> None:
        """Until SEC was asked `count` times; everyone else gets time to join."""
        while len(self.asked) < count:
            await asyncio.sleep(0)
        for _ in range(20):
            await asyncio.sleep(0)


async def ask_api(*paths: str) -> list[httpx.Response]:
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://testserver"
    ) as browser:
        return await asyncio.gather(
            *(browser.get(f"/v1/companies/{path}") for path in paths)
        )


@pytest.fixture
def api():
    def use(sec: FakeSec, *paths: str) -> list[httpx.Response]:
        service = CompanyOverviewService(sec.client)
        app.dependency_overrides[get_company_service] = lambda: service
        return asyncio.run(ask_api(*paths))

    yield use
    app.dependency_overrides.clear()


STATEMENTS = (
    "overview",
    "income-statements/2026",
    "cash-flow-statements/2026",
    "balance-sheets/2026",
    "earnings-per-share/2026",
    "shares-outstanding/2026",
)


def test_six_requests_at_once_download_each_file_once(tmp_path, api) -> None:
    sec = FakeSec(tmp_path)

    responses = api(
        sec, *(f"{ticker}/{path}" for ticker in ("AAPL", "MSFT") for path in STATEMENTS)
    )

    assert [response.status_code for response in responses] == [200] * 12
    # Microsoft's cash flow also reads one file of its 10-K. No ticker list.
    assert Counter(sec.asked) == {name: 1 for name in SEC_FILES}


def test_waiting_requests_get_the_same_error_and_the_next_one_asks_again(tmp_path) -> None:
    async def scenario() -> None:
        sec = FakeSec(tmp_path, httpx.Response(503))
        sec.gate = asyncio.Event()
        waiting = [
            asyncio.create_task(sec.client.get_company_facts(APPLE)) for _ in range(6)
        ]
        await sec.waiting()
        sec.gate.set()
        errors = await asyncio.gather(*waiting, return_exceptions=True)

        assert isinstance(errors[0], SecUpstreamError)
        assert all(error is errors[0] for error in errors)
        assert len(sec.asked) == 1

        again = await sec.client.get_company_facts(APPLE)
        assert again.state == DataState.LIVE
        assert len(sec.asked) == 2

    asyncio.run(scenario())


def test_the_first_caller_leaving_does_not_fail_the_others(tmp_path) -> None:
    async def scenario() -> None:
        sec = FakeSec(tmp_path)
        sec.gate = asyncio.Event()
        first = asyncio.create_task(sec.client.get_company_facts(APPLE))
        await sec.waiting()
        others = [
            asyncio.create_task(sec.client.get_company_facts(APPLE)) for _ in range(3)
        ]
        await sec.waiting()
        first.cancel()
        with pytest.raises(asyncio.CancelledError):
            await first
        sec.gate.set()

        results = await asyncio.gather(*others)
        assert [result.payload["cik"] for result in results] == [320193] * 3
        assert len(sec.asked) == 1

    asyncio.run(scenario())


@pytest.mark.parametrize(
    ("answers", "asked_at"),
    [
        # No Retry-After: 1 s, then 2 s, each with the random part (0.25 here).
        ([too_many()], [0, 1.25]),
        ([too_many(), too_many()], [0, 1.25, 3.5]),
        ([too_many("soon")], [0, 1.25]),
        # With Retry-After: exactly what SEC asks for, as seconds or as a date.
        ([too_many("3")], [0, 3]),
        ([too_many(format_datetime(NOW + timedelta(seconds=4), usegmt=True))], [0, 4]),
        # "Now" still keeps to two requests a second.
        ([too_many("0")], [0, 0.5]),
    ],
)
def test_a_429_is_waited_out_and_the_real_figures_are_served(
    tmp_path, api, answers, asked_at
) -> None:
    sec = FakeSec(tmp_path, *answers)

    [response] = api(sec, "AAPL/overview")

    assert response.status_code == 200
    assert response.json()["series"][-1]["value"] == 478_834_000_000
    assert response.json()["dataStatus"]["state"] == "live"
    assert sec.asked_at == asked_at


@pytest.mark.parametrize(
    ("answers", "asked_at"),
    [
        # SEC keeps refusing: two retries, then give up.
        ([too_many()] * 9, [0, 1.25, 3.5]),
        # SEC wants a longer wait than a page can take: do not wait at all.
        ([too_many("6")], [0]),
        ([too_many("600")], [0]),
        ([too_many(format_datetime(NOW + timedelta(minutes=10), usegmt=True))], [0]),
        # The limit is for all waits together: 3 + 3 is too long.
        ([too_many("3"), too_many("3")], [0, 3]),
    ],
)
def test_when_sec_keeps_refusing_nothing_is_shown_instead(
    tmp_path, api, answers, asked_at
) -> None:
    sec = FakeSec(tmp_path, *answers)

    [response] = api(sec, "AAPL/overview")

    assert response.status_code == 502
    assert response.json() == {"detail": "SEC data is temporarily unavailable."}
    assert sec.asked_at == asked_at
    assert sec.cache.get("company-facts", APPLE) is None


def test_other_errors_are_not_retried(tmp_path, api) -> None:
    sec = FakeSec(tmp_path, httpx.Response(503))

    [response] = api(sec, "AAPL/overview")

    assert response.status_code == 502
    assert sec.asked == [APPLE_FILE]


def test_another_companys_file_is_an_error_and_is_not_cached(tmp_path, api) -> None:
    microsoft = httpx.Response(200, content=SEC_FILES["CIK0000789019.json"].read_bytes())
    sec = FakeSec(tmp_path, microsoft)

    [refused] = api(sec, "AAPL/overview")
    [served] = api(sec, "AAPL/overview")

    assert refused.status_code == 502
    assert refused.json() == {"detail": "SEC data is temporarily unavailable."}
    assert served.json()["series"][-1]["value"] == 478_834_000_000
