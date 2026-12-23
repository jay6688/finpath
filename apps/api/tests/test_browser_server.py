import asyncio
from pathlib import Path

import httpx
import pytest

from app.main import app as production_app
from tests.browser_server import app as browser_app


API_ROOT = Path(__file__).resolve().parents[1]


@pytest.mark.parametrize("ticker", ["aapl", "msft", "wmt"])
def test_browser_server_answers_from_the_offline_fixtures(ticker: str) -> None:
    async def request() -> httpx.Response:
        transport = httpx.ASGITransport(app=browser_app)
        async with httpx.AsyncClient(
            transport=transport, base_url="http://testserver"
        ) as client:
            return await client.get(f"/v1/companies/{ticker}/overview")

    response = asyncio.run(request())

    assert response.status_code == 200
    # Fixture answers are always "cached": nothing was downloaded.
    assert response.json()["dataStatus"]["state"] == "cached"


def test_deployed_api_never_uses_the_browser_test_server() -> None:
    assert production_app is not browser_app
    assert production_app.dependency_overrides == {}
    deployed = [API_ROOT / "index.py", *(API_ROOT / "app").rglob("*.py")]
    for path in deployed:
        source = path.read_text(encoding="utf-8")
        assert "browser_server" not in source, path
        assert "fixture_loader" not in source, path
