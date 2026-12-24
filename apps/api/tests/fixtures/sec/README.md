# Trimmed SEC fixtures

These fixtures preserve the relevant shape of SEC's ticker map and Company Facts responses while retaining only the fields required by V0.

`aapl_companyfacts.json` proves Revenue tag selection, annual-period filtering,
comparative-fact deduplication, and the complete FY2025 provenance chain. It
also retains the nine FY2025 facts required to reconcile Apple's Revenue to Net
income and the complete FY2025 cash-flow facts required to reconcile Operating,
Investing, Financing, the net cash change, and beginning-to-ending cash from one
filing context. It also retains the reviewed FY2025 instant Balance Sheet totals
and cash fact, plus the reviewed marketable-securities and borrowing lines used
by Lesson 09. The fixture intentionally includes a quarterly
Revenue fact, an invalid short-duration fact, a comparative Gross Profit fact,
and an identical duplicate Net Income fact so those boundaries remain tested.
It also keeps the five reviewed FY2025 reported facts used by Lesson 11: the
earnings numerator, basic and diluted weighted-average shares, and reported
Basic and Diluted EPS.
The `dei:EntityCommonStockSharesOutstanding` instant retains Apple's reviewed
10-K cover-page value and whole-share unit for the Market Cap alignment
foundation.
It also keeps the FY2024 facts from Apple's FY2024 Form 10-K (accession
`0000320193-24-000123`, filed 2024-11-01) needed for the reviewed FY2024 income
statement and cash-flow statement, including both cash instants
(2023-09-30 and 2024-09-28) from that filing. Where the fixture already held
the FY2025 filing's FY2024 comparatives (for example Revenue, Gross Profit and
the 2024-09-28 cash instant), they stay alongside, so tests prove FY2024 is read
from its own filing. Values and context fields were copied unchanged from SEC
Company Facts.
It also keeps the facts from Apple's FY2026 Form 10-K (accession
`0000320193-26-000026`, filed 2026-11-03) for every reviewed line above, the
cover-page share count, and a few of the FY2025 and FY2024 comparatives that
filing repeats, so tests prove each year is read from its own filing. They were
cut by script from the SEC Company Facts response downloaded on 2026-12-23,
with only the `frame` field left out.
Do not replace it with an unexplained full Company Facts dump.

`msft_companyfacts.json` preserves Microsoft's reviewed FY2026 Revenue history
and the nine same-context Income Statement facts required by the explicit
Microsoft FY2026 profile, plus the reviewed instant Balance Sheet totals, cash,
short-term investment and borrowing facts used by Lessons 08 and 09. Source:
Microsoft Form 10-K filed 2026-07-29,
accession `0001193125-26-323660`.
It also keeps the five reviewed FY2026 EPS facts used by Lesson 11.
The reviewed `dei` cover-page instant is retained separately from those
duration denominators.
Its FY2026 Cash Flow Statement facts (with the FY2025 comparatives from the same
filing) were cut by script from the real Company Facts response.

`msft_fy2026_filing_xbrl.xml` is a trimmed copy of the XBRL data file inside that
same filing (`msft-20260630_htm.xml`). Company Facts leaves out tags a company
defines itself, and four rows of Microsoft's Cash Flow Statement use such tags.
Every element is copied unchanged from the SEC file: the filing's identity, those
four rows for all three years, their contexts and unit, and one segment context
the parser must ignore. Nothing in it is written by hand.

`wmt_companyfacts.json` preserves Walmart's reviewed five-year Total revenues
history and a competing FY2026 Net sales fact. It proves that FinPath selects
the reviewed `Revenues` concept rather than relying on global taxonomy priority.
It also keeps Walmart's reviewed instant Balance Sheet, cash and borrowing facts. The fixture
intentionally has no direct total-liabilities fact: five complete filed
liability components support an explicit derived total in offline tests.
Source: Walmart Form 10-K filed 2026-03-13, accession
`0000104169-26-000055`.
The Walmart fixture also retains both consolidated `ProfitLoss` and the
parent-attributable `NetIncomeLoss` so Lesson 11 proves it uses the reviewed EPS
numerator rather than the larger consolidated figure.
It also retains Walmart's reviewed `dei` cover-page shares instant dated after
the company's Nasdaq listing transfer.
