import asyncio
from dataclasses import dataclass
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import random
import time
from typing import Any, Awaitable, Callable

import httpx

from app.cache.sqlite_cache import CacheEntry, SqliteJsonCache
from app.core.settings import Settings
from app.schemas.company import DataState
from app.services.sec.filing_xbrl import FilingXbrlError, parse_filing_facts
from app.services.sec.provenance import (
    build_filing_file_url,
    require_company_facts_cik,
)


SEC_COMPANY_FACTS_URL = "https://data.sec.gov/api/xbrl/companyfacts/CIK{cik}.json"

# A filing never changes after it is accepted, so its data file is kept.
FILING_FACTS_TTL_SECONDS = 365 * 24 * 60 * 60

# When SEC answers 429 (too many requests), wait and ask again. A learner is
# waiting for the page, so all waits for one file together stay within the limit.
MAX_RATE_LIMIT_RETRIES = 2
MAX_RATE_LIMIT_WAIT_SECONDS = 5.0
# Waits used when SEC does not say how long. Up to half a second is added at
# random, so that several API instances do not all come back at the same moment.
DEFAULT_RATE_LIMIT_WAITS_SECONDS = (1.0, 2.0)
MAX_JITTER_SECONDS = 0.5


class SecConfigurationError(RuntimeError):
    pass


class SecUpstreamError(RuntimeError):
    pass


@dataclass(frozen=True)
class SecPayload:
    payload: dict[str, Any]
    state: DataState
    retrieved_at: datetime


class SecClient:
    def __init__(
        self,
        settings: Settings,
        cache: SqliteJsonCache,
        *,
        clock: Callable[[], datetime] | None = None,
        monotonic: Callable[[], float] | None = None,
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
        jitter: Callable[[], float] | None = None,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self.settings = settings
        self.cache = cache
        self.clock = clock or (lambda: datetime.now(timezone.utc))
        self.monotonic = monotonic or time.monotonic
        self.sleep = sleep
        self.jitter = jitter or (lambda: random.uniform(0, MAX_JITTER_SECONDS))
        self._transport = transport
        self._in_flight: dict[tuple[str, str], asyncio.Task[SecPayload]] = {}
        self._rate_lock = asyncio.Lock()
        self._last_request_started: float | None = None

    async def get_company_facts(self, cik: str) -> SecPayload:
        normalized_cik = cik.strip().zfill(10)
        url = SEC_COMPANY_FACTS_URL.format(cik=normalized_cik)

        async def load() -> dict[str, Any]:
            payload = await self._request_json(url)
            # Another company's file must not sit in the cache for hours.
            require_company_facts_cik(payload, normalized_cik, SecUpstreamError)
            return payload

        return await self._get_cached_json(
            namespace="company-facts",
            cache_key=normalized_cik,
            url=url,
            ttl_seconds=self.settings.sec_company_facts_ttl_seconds,
            load=load,
        )

    async def get_filing_facts(
        self, cik: str, accession: str, file_name: str, xbrl_namespace: str
    ) -> SecPayload:
        """The company's own tagged annual facts from one filing's data file.

        Only the small extracted result is cached, not the whole file.
        """
        url = build_filing_file_url(cik, accession, file_name)

        async def load() -> dict[str, Any]:
            response = await self._request(url, accept="application/xml, text/xml")
            try:
                return parse_filing_facts(response.content, namespace=xbrl_namespace)
            except FilingXbrlError as error:
                raise SecUpstreamError(str(error)) from error

        return await self._get_cached_json(
            namespace="filing-facts",
            cache_key=f"{accession}/{file_name}",
            url=url,
            ttl_seconds=FILING_FACTS_TTL_SECONDS,
            load=load,
        )

    async def _get_cached_json(
        self,
        *,
        namespace: str,
        cache_key: str,
        url: str,
        ttl_seconds: int,
        load: Callable[[], Awaitable[dict[str, Any]]],
    ) -> SecPayload:
        now = self.clock()
        cached = self.cache.get(namespace, cache_key)
        if cached and cached.is_fresh(now, ttl_seconds):
            return self._from_cache(cached, DataState.CACHED)

        # One download per file: whoever asks while it runs waits for the same
        # result, or the same error. It is a task of its own behind a shield, so
        # one caller going away does not stop it for the others.
        key = (namespace, cache_key)
        task = self._in_flight.get(key)
        if task is None or task.done():
            task = asyncio.create_task(
                self._refresh(
                    namespace=namespace,
                    cache_key=cache_key,
                    url=url,
                    cached=cached,
                    load=load,
                )
            )
            self._in_flight[key] = task
            task.add_done_callback(lambda done: self._forget(key, done))
        return await asyncio.shield(task)

    def _forget(self, key: tuple[str, str], task: asyncio.Task[SecPayload]) -> None:
        if self._in_flight.get(key) is task:
            del self._in_flight[key]
        # Read the error even if every caller has gone, or asyncio logs it as lost.
        if not task.cancelled():
            task.exception()

    async def _refresh(
        self,
        *,
        namespace: str,
        cache_key: str,
        url: str,
        cached: CacheEntry | None,
        load: Callable[[], Awaitable[dict[str, Any]]],
    ) -> SecPayload:
        try:
            payload = await load()
        except (httpx.HTTPError, SecConfigurationError, SecUpstreamError) as error:
            if cached and cached.can_serve_stale(
                self.clock(), self.settings.sec_stale_if_error_seconds
            ):
                return self._from_cache(cached, DataState.STALE)
            if isinstance(error, SecConfigurationError):
                raise
            raise SecUpstreamError(f"SEC request failed for {url}") from error

        retrieved_at = self.clock()
        self.cache.set(namespace, cache_key, payload, retrieved_at)
        return SecPayload(
            payload=payload,
            state=DataState.LIVE,
            retrieved_at=retrieved_at,
        )

    async def _request_json(self, url: str) -> dict[str, Any]:
        response = await self._request(url, accept="application/json")
        try:
            payload = response.json()
        except ValueError as error:
            raise SecUpstreamError("SEC returned invalid JSON") from error

        if not isinstance(payload, dict):
            raise SecUpstreamError("SEC returned a non-object JSON payload")
        return payload

    async def _request(self, url: str, *, accept: str) -> httpx.Response:
        try:
            user_agent = self.settings.require_sec_user_agent()
        except RuntimeError as error:
            raise SecConfigurationError(str(error)) from error

        headers = {
            "User-Agent": user_agent,
            "Accept-Encoding": "gzip, deflate",
            "Accept": accept,
        }
        timeout = httpx.Timeout(15.0, connect=10.0)
        waited = 0.0
        async with httpx.AsyncClient(
            timeout=timeout, follow_redirects=True, transport=self._transport
        ) as client:
            for retry in range(MAX_RATE_LIMIT_RETRIES + 1):
                await self._wait_for_rate_slot()
                response = await client.get(url, headers=headers)
                if (
                    response.status_code != httpx.codes.TOO_MANY_REQUESTS
                    or retry == MAX_RATE_LIMIT_RETRIES
                ):
                    break
                wait_seconds = self._rate_limit_wait(response, retry)
                if waited + wait_seconds > MAX_RATE_LIMIT_WAIT_SECONDS:
                    break
                await self.sleep(wait_seconds)
                waited += wait_seconds
        response.raise_for_status()
        return response

    def _rate_limit_wait(self, response: httpx.Response, retry: int) -> float:
        """Seconds to wait after a 429: what SEC asks for, or a short default."""
        header = response.headers.get("Retry-After", "").strip()
        if header.isascii() and header.isdigit():
            return float(header)
        try:
            retry_at = parsedate_to_datetime(header)
        except ValueError:
            return DEFAULT_RATE_LIMIT_WAITS_SECONDS[retry] + self.jitter()
        if retry_at.tzinfo is None:
            retry_at = retry_at.replace(tzinfo=timezone.utc)
        return max(0.0, (retry_at - self.clock()).total_seconds())

    async def _wait_for_rate_slot(self) -> None:
        minimum_interval = 1 / self.settings.sec_requests_per_second
        async with self._rate_lock:
            now = self.monotonic()
            if self._last_request_started is not None:
                wait_seconds = minimum_interval - (now - self._last_request_started)
                if wait_seconds > 0:
                    await self.sleep(wait_seconds)
            self._last_request_started = self.monotonic()

    @staticmethod
    def _from_cache(entry: CacheEntry, state: DataState) -> SecPayload:
        return SecPayload(
            payload=entry.payload,
            state=state,
            retrieved_at=entry.fetched_at,
        )
