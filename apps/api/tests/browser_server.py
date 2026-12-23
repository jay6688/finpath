"""The real FinPath API with SEC answers read from the reviewed test fixtures.

Only for the browser tests (`apps/web/tests/browser`): routes, validation and
calculations are the production code; only the SEC download is replaced, so a
test run never calls SEC. The deployed entrypoint (`index.py`) never loads this
file; `test_browser_server.py` checks that.
"""

from app.api.dependencies import get_company_service
from app.domain.company_service import CompanyOverviewService
from app.main import create_app
from tests.fixture_loader import FixtureSecDataSource


app = create_app(docs_enabled=False)
app.dependency_overrides[get_company_service] = lambda: CompanyOverviewService(
    FixtureSecDataSource()
)
