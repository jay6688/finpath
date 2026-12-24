# FinPath

FinPath is a beginner-first financial learning platform. Its current V1
Company Analysis Basics path builds one connected learning loop:

> Open FinPath → choose a reviewed company → learn how its income, cash flow and financial-position facts connect → trace every number and calculation to a source.

The product does not tell users what to buy. This V1 path does not include authentication, an AI tutor, gamification, paper trading, news, trade execution, or PWA behavior.

## Repository status

The frontend is the **V6 paper desk** (see
[`docs/v6-paper-desk.md`](docs/v6-paper-desk.md)): each of the 15 Company
Analysis Basics lessons is a few short steps on one desk, where real amounts are
strips of paper that get cut, moved and compared to scale. The V2 lesson bodies
are kept under **Practice more** and **More detail**. The lessons and their data
include:

- a runnable Next.js product shell and real-data Apple company page;
- a FastAPI company endpoint backed by SEC ticker and Company Facts data;
- annual Revenue normalization with complete filing provenance;
- a progressive FY2026 Profit lesson backed by one coherent SEC filing context;
- exact income-statement reconciliation from Total net sales to Net income;
- a discovery-first Net Profit Margin lesson derived from validated Revenue and Net Income;
- a guess-first $100 strip cut at the reported share, low-pressure application, and explicit rounding evidence;
- complete FY2026 Operating, Investing, and Financing Cash Flow models for Apple and Microsoft, each from one filing context;
- exact section, net-change, and beginning-to-ending cash reconciliations;
- a simple Free Cash Flow lesson derived from reported Operating Cash Flow and property and equipment purchases, with an explicit non-GAAP/definition boundary;
- reviewed AAPL, MSFT and WMT Balance Sheet profiles with exact instant-date provenance;
- Balance Sheet and Cash & Debt lessons that keep reported facts, Total Liabilities and FinPath-derived simple borrowings distinct;
- a reviewed EPS & Share Count lesson for AAPL, MSFT and WMT that keeps company-reported EPS distinct from FinPath's verification;
- a provider-neutral exact-date market-price domain and Marketstack EOD adapter,
  disabled by default with no public price endpoint or UI;
- a separate normalized market-data cache with explicit live, cached and stale states;
- reviewed point-in-time cover-page share counts and an internal exact-date
  Market Cap alignment domain, with no public Market Cap or price UI enabled;
- a Market Cap lesson that combines reviewed point-in-time shares with a
  learner-entered educational price, without presenting it as live market data;
- a P/E lesson that combines the learner-entered educational price with
  reviewed annual Diluted EPS;
- reviewed AAPL, MSFT and WMT Business Model profiles backed by their annual
  Form 10-K narrative, with company-specific offerings, counterparties, money
  paths, business structure and explicit source boundaries;
- an Apple-only Company Analysis Capstone that composes the complete reviewed
  FY2026 evidence chain, preserves reported/derived/narrative boundaries, and
  marks current valuation as not assessed without verified market-price evidence;
- an existing separate SQLite cache containing only public SEC JSON;
- sourced English and Chinese Revenue learning content;
- deterministic SEC fixtures and an optional live smoke test;
- architecture, data-contract, design-research, and product-brief documentation.

Public market-price display is not approved. Marketstack plan wording does not
yet establish redistribution/display rights, so the committed licensing gate
remains false and normal FinPath development requires no provider account or
key. See [`docs/market-data-provider.md`](docs/market-data-provider.md).
The internal alignment model is documented in
[`docs/market-cap-alignment.md`](docs/market-cap-alignment.md).

The UI never substitutes a hard-coded financial value when the API or SEC is unavailable.

Lesson 3 already teaches the reported layers from Revenue through costs,
operating expenses, tax and Net Income, so FinPath does not add a duplicate
Profit Layers lesson. Apple is the only V1 Capstone company because it is the
only current company with the complete reviewed evidence chain required for
that synthesis. Market data remains unapproved and unexposed. Still open: formal
screen-reader certification and a real beginner usability study. The wider long-term FinPath product is not finished.

## Prerequisites

- Node.js 20.9 or newer
- Python 3.12

FinPath uses the pnpm version pinned in `package.json` through Corepack. You do
not need to install pnpm globally, run `corepack enable`, use administrator
permissions, or approve LAN access.

## One-time setup

From the repository root (`D:\gpt work\finpath`), install the two applications:

```text
corepack pnpm install
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install uv==0.13.9
.\.venv\Scripts\python.exe -m uv export -q --project apps/api --locked --extra dev --no-emit-project --output-file apps/api/var/locked.txt
.\.venv\Scripts\python.exe -m uv pip install -r apps/api/var/locked.txt -e ./apps/api
```

Copy `.env.example` to a new file named `.env`, then add a real project contact
to `SEC_USER_AGENT`. `.env` is ignored by Git. FinPath reads it without showing
the contact in startup output, and an explicitly supplied process environment
value still takes precedence.

## Recommended beginner startup

Double-click:

```text
scripts\start-finpath.cmd
```

You can run that same command from either Command Prompt or PowerShell. It:

1. checks Corepack, the Python environment, dependencies, `.env`, and ports;
2. starts FastAPI and waits for its health check;
3. starts Next.js and waits for the homepage;
4. opens `http://127.0.0.1:3000/` in the browser.

Keep the startup window open. Press Enter in it to stop only the API and web
process trees created by that launch. If the window was closed, run
`scripts\stop-finpath.cmd`; it verifies the recorded process ID, start time,
executable, and project directory before stopping anything.

Startup logs and the temporary process record live under the Git-ignored
`apps/api/var/` directory. Ports 3000 and 8000 must be free. If either is in
use, startup reports the port and stops without killing its owner.

## Manual startup — PowerShell

Open two PowerShell windows in the repository root. In the first:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir apps/api --host 127.0.0.1 --port 8000 --reload
```

In the second:

```powershell
corepack pnpm dev:web
```

## Manual startup — Command Prompt

PowerShell commands such as `$env:NAME=...` do not work in Command Prompt.
They are not needed here because the API reads the project `.env` itself.

Open two Command Prompt windows. In each one, first run:

```bat
cd /d "D:\gpt work\finpath"
```

Then start the API in the first window:

```bat
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir apps/api --host 127.0.0.1 --port 8000 --reload
```

Start the web app in the second:

```bat
corepack pnpm dev:web
```

Both servers bind only to `127.0.0.1`. Normal V1 development does not expose
them to the local network and should not require a Windows Firewall exception.

The root `.env` configures the API. The browser requests the Next.js page, and
the Next.js server calls FastAPI at a process-level `FINPATH_API_BASE_URL` when
one is supplied, otherwise at the built-in `http://127.0.0.1:8000` default. The
browser does not call FastAPI directly, so FinPath does not enable CORS middleware.

## Checks

```powershell
corepack pnpm check:web
corepack pnpm test:web
.\.venv\Scripts\python.exe -m pytest apps/api/tests --basetemp apps/api/var/pytest
```

The normal API suite uses deterministic SEC and synthetic Marketstack-shaped
fixtures and never calls either provider. Optional live tests read credentials
from the ignored project `.env`.

PowerShell:

```powershell
$env:FINPATH_RUN_LIVE_SEC_TEST="1"
.\.venv\Scripts\python.exe -m pytest apps/api/tests/test_live_sec_smoke.py -m live --basetemp apps/api/var/pytest-live
```

Command Prompt:

```bat
set FINPATH_RUN_LIVE_SEC_TEST=1
.\.venv\Scripts\python.exe -m pytest apps/api/tests/test_live_sec_smoke.py -m live --basetemp apps/api/var/pytest-live
```

The optional Marketstack smoke test additionally requires a locally supplied
`MARKETSTACK_ACCESS_KEY` and explicit
`FINPATH_RUN_LIVE_MARKET_DATA_TEST=1`. It makes one exact-date EOD request and
is not part of normal CI.

## Preview deployment

The approved preview architecture uses two Vercel Hobby projects connected to
the same private GitHub repository: one for `apps/web` and one for `apps/api`.
The backend's SQLite file remains a disposable cache of public SEC responses;
no user data is stored there. Production configuration, secret handling,
project settings, and the public validation checklist are documented in
[`docs/preview-deployment.md`](docs/preview-deployment.md).

## Important documentation

- [`PROJECT_BRIEF.md`](PROJECT_BRIEF.md)
- [`docs/v0-architecture.md`](docs/v0-architecture.md)
- [`docs/data-contract.md`](docs/data-contract.md)
- [`docs/market-data-provider.md`](docs/market-data-provider.md)
- [`docs/market-cap-alignment.md`](docs/market-cap-alignment.md)
- [`docs/v6-paper-desk.md`](docs/v6-paper-desk.md)
- [`docs/yearly-data-update.md`](docs/yearly-data-update.md)
- [`docs/production-v2-release.md`](docs/production-v2-release.md)
- [`docs/v1-qa-report.md`](docs/v1-qa-report.md)
- [`docs/novice-test-plan.md`](docs/novice-test-plan.md)
- [`docs/design/research.md`](docs/design/research.md)
- [`docs/design/product-visual-direction.md`](docs/design/product-visual-direction.md)
