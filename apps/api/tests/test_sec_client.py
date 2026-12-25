import asyncio
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import AsyncMock

import httpx
import pytest

from app.cache.sqlite_cache import SqliteJsonCache
from app.core.settings import Settings
from app.schemas.company import DataState
from app.services.sec.client import SecClient, SecUpstreamError


NOW = datetime(2026, 8, 19, tzinfo=timezone.utc)
APPLE = "0000320193"
APPLE_FACTS = {"cik": 320193, "entityName": "Apple Inc.", "facts": {}}


def make_settings(cache_path) -> Settings:
    return Settings(
        sec_user_agent="FinPath tests test@example.invalid",
        sec_requests_per_second=2.0,
        sec_company_facts_ttl_seconds=6 * 60 * 60,
        sec_stale_if_error_seconds=7 * 24 * 60 * 60,
        sec_cache_path=cache_path,
    )


def test_fresh_cache_avoids_network(tmp_path) -> None:
    cache_path = tmp_path / "cache.sqlite3"
    cache = SqliteJsonCache(cache_path)
    cache.set("company-facts", APPLE, {"cached": True}, NOW)
    client = SecClient(make_settings(cache_path), cache, clock=lambda: NOW)
    client._request_json = AsyncMock()  # type: ignore[method-assign]

    result = asyncio.run(client.get_company_facts(APPLE))

    assert result.state == DataState.CACHED
    assert result.payload == {"cached": True}
    client._request_json.assert_not_awaited()


def test_successful_request_is_cached(tmp_path) -> None:
    cache_path = tmp_path / "cache.sqlite3"
    cache = SqliteJsonCache(cache_path)
    client = SecClient(make_settings(cache_path), cache, clock=lambda: NOW)
    client._request_json = AsyncMock(  # type: ignore[method-assign]
        return_value=APPLE_FACTS
    )

    result = asyncio.run(client.get_company_facts(APPLE))
    cached = cache.get("company-facts", APPLE)

    assert result.state == DataState.LIVE
    assert cached is not None
    assert cached.payload == APPLE_FACTS


def test_stale_cache_is_used_only_when_refresh_fails(tmp_path) -> None:
    cache_path = tmp_path / "cache.sqlite3"
    cache = SqliteJsonCache(cache_path)
    fetched_at = NOW - timedelta(days=2)
    cache.set("company-facts", APPLE, {"lastKnown": True}, fetched_at)
    client = SecClient(make_settings(cache_path), cache, clock=lambda: NOW)
    client._request_json = AsyncMock(  # type: ignore[method-assign]
        side_effect=httpx.ConnectError("SEC unavailable")
    )

    result = asyncio.run(client.get_company_facts(APPLE))

    assert result.state == DataState.STALE
    assert result.retrieved_at == fetched_at
    assert result.payload == {"lastKnown": True}


FILING = (
    "0000789019",
    "0001193125-26-323660",
    "msft-20260630_htm.xml",
    "http://www.microsoft.com/20260630",
)


def test_filing_facts_are_parsed_once_and_cached_small(tmp_path) -> None:
    xml = (Path(__file__).parent / "fixtures/sec/msft_fy2026_filing_xbrl.xml").read_bytes()
    cache = SqliteJsonCache(tmp_path / "cache.sqlite3")
    client = SecClient(make_settings(cache.path), cache, clock=lambda: NOW)
    client._request = AsyncMock(  # type: ignore[method-assign]
        return_value=httpx.Response(200, content=xml)
    )

    first = asyncio.run(client.get_filing_facts(*FILING))
    second = asyncio.run(client.get_filing_facts(*FILING))

    assert (first.state, second.state) == (DataState.LIVE, DataState.CACHED)
    assert first.payload == second.payload
    assert first.payload["cik"] == "0000789019"
    client._request.assert_awaited_once()
    assert client._request.await_args.args[0].endswith("/msft-20260630_htm.xml")


def test_an_unreadable_filing_data_file_fails_and_is_not_cached(tmp_path) -> None:
    cache = SqliteJsonCache(tmp_path / "cache.sqlite3")
    client = SecClient(make_settings(cache.path), cache, clock=lambda: NOW)
    client._request = AsyncMock(  # type: ignore[method-assign]
        return_value=httpx.Response(200, content=b"<html>busy</html>")
    )

    with pytest.raises(SecUpstreamError):
        asyncio.run(client.get_filing_facts(*FILING))
    assert cache.get("filing-facts", "0001193125-26-323660/msft-20260630_htm.xml") is None
