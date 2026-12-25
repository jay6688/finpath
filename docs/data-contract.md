# V0 Data Contract

## Revenue history endpoint

```http
GET /v1/companies/{ticker}/overview
```

The ticker must be in the reviewed registry (`apps/api/app/domain/company_registry.py`), which holds each company's CIK. SEC's ticker list is not used.

## Response responsibilities

The API must provide:

- company identity;
- normalized Revenue metadata;
- annual observations;
- a source URL for every observation;
- live/cached status and retrieval time.

```json
{
  "company": {
    "ticker": "AAPL",
    "name": "Apple Inc.",
    "cik": "0000320193"
  },
  "metric": {
    "id": "revenue",
    "label": "Revenue",
    "currency": "USD",
    "taxonomyTag": "RevenueFromContractWithCustomerExcludingAssessedTax"
  },
  "series": [
    {
      "fiscalYear": 2026,
      "startDate": "2025-09-28",
      "endDate": "2026-09-26",
      "value": 478834000000,
      "form": "10-K",
      "filedAt": "2026-11-03",
      "accession": "0000320193-26-000026",
      "sourceUrl": "https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/0000320193-26-000026-index.htm"
    }
  ],
  "dataStatus": {
    "state": "live",
    "retrievedAt": "2026-08-19T00:00:00Z"
  }
}
```

## Revenue selection policy

1. Prefer `RevenueFromContractWithCustomerExcludingAssessedTax`.
2. Allow reviewed fallbacks `Revenues` and `SalesRevenueNet`.
3. Select USD annual facts from `10-K` or `10-K/A` with `fp == FY`.
4. Validate a plausible annual duration before accepting a fact.
5. Deduplicate repeated comparative facts by period end, retaining the latest filed version for the current-best-known view.
6. Return the five most recent fiscal years.
7. Preserve accession, form, filed date, fiscal period, taxonomy tag, and filing URL.
8. Return an explicit unsupported-data error instead of converting missing data to zero.

## Golden provenance assertion

The AAPL integration test must assert all of the following together:

```text
value       = 478834000000
fiscalYear  = 2026
endDate     = 2026-09-26
form        = 10-K
accession   = 0000320193-26-000026
filedAt     = 2026-11-03
sourceUrl   = valid SEC filing URL for that accession
```

The deterministic integration test now derives this complete assertion from a recorded, SEC-shaped Company Facts fixture. It does not rely on SEC network availability.

## Filing link construction

`sourceUrl` is derived only from the normalized CIK and accession:

```text
https://www.sec.gov/Archives/edgar/data/{CIK without leading zeroes}/{accession without hyphens}/{accession}-index.htm
```

The pipeline links to the official filing index and never guesses a company-controlled primary-document filename.

## Company identity

All six company endpoints (Revenue history, income statement, cash flow, balance
sheet, earnings per share, shares outstanding) compare the `cik` inside the
Company Facts file with the registry's CIK before reading any figure. A file with
another CIK, or none, is an error: no figure is returned and the file is not cached.

## Cache status

- `live`: the payload was retrieved from SEC for this request and stored. Requests
  that wait for the same download all report `live`.
- `cached`: the payload was within its fresh TTL and no SEC call was made.
- `stale`: SEC refresh failed and a still-eligible last-known public payload was used.

`retrievedAt` always describes when the displayed upstream payload was retrieved, not when the browser rendered the page.

## Reviewed fiscal years

`GET /v1/companies` lists each reviewed company. `reviewedFiscalYear` is the
latest reviewed year and remains the default every lesson requests.
`reviewedFiscalYears` lists, newest first, every year reviewed for each
fiscal-year route (`incomeStatement`, `cashFlow`, `balanceSheet`,
`earningsPerShare`, `sharesOutstanding`); a disabled capability has an empty
list. A year listed for one statement says nothing about another statement in
that year. The source of truth is
`apps/api/app/domain/company_registry.py`, and a test keeps it identical to the
statement profile tables.

## FY income-statement endpoint

```http
GET /v1/companies/{ticker}/income-statements/{fiscal_year}
```

The Profit lesson uses this narrow statement contract. The API returns one
coherent annual filing context rather than selecting each line independently.
Reviewed profiles: Apple FY2026, FY2025 and FY2024, Microsoft FY2026. Any other
company or year fails closed as unavailable before Company Facts are fetched.

The ordered `statement.lines` are:

```text
Total net sales
- Total cost of sales
= Gross margin
- Total operating expenses
= Operating income
+ signed Other income/(expense), net
= Income before provision for income taxes
- Provision for income taxes
= Net income
```

Each line carries a stable FinPath id, SEC taxonomy tag and taxonomy label,
integer USD value, and presentation role. Deduction facts remain positive as
reported by Company Facts; `Other income/(expense), net` preserves its signed
value. Apple-specific display labels live in reviewed teaching content and are
rendered only when the returned fiscal year and accession match that content.

### Statement selection and reconciliation policy

1. Select the requested annual Revenue fact as the statement anchor.
2. Require every other fact to match its accession, start date, end date,
   fiscal year, form, and USD unit.
3. Collapse only identical duplicates. Reject conflicting duplicates, missing
   lines, and cross-filing combinations as unsupported instead of using zero.
4. Validate all four reported arithmetic relationships before responding.
5. Build one official SEC filing-index URL from CIK and accession and retain
   the shared filed date and period metadata.
6. Return the same `live`, `cached`, or `stale` retrieval status used by the
   Revenue endpoint.

## FY cash-flow-statement endpoint

```http
GET /v1/companies/{ticker}/cash-flow-statements/{fiscal_year}
```

The Cash Flow lessons use a separate statement contract rather than presenting
cash-flow facts as income-statement lines. The endpoint returns three ordered
sections—Operating, Investing, and Financing—plus the reported net change,
beginning/ending cash balances and, when the filed statement has one, its
exchange-rate line, in one coherent annual filing context.
`cashMovement.exchangeRateEffect` is `null` when the statement has no such line;
that is not the same as zero.

The response model is reusable, while taxonomy-row and sign rules are selected
from an explicitly reviewed company/fiscal-year statement profile. Reviewed
profiles: Apple FY2026, FY2025 and FY2024 (each from its own 10-K, never from a later
filing's comparative column) and Microsoft FY2026. An unreviewed company or year fails as
unsupported instead of silently inheriting Apple's row requirements.

The SEC Company Facts taxonomy expresses some asset and liability changes as
economic increases/decreases, while Apple's cash-flow statement displays their
signed effect on operating cash. The extractor applies explicit, tag-specific
sign normalization and then requires the complete ordered reconciliation to sum
exactly to the reported operating-cash total.

Selection and trust boundaries match the income-statement contract:

1. Select the requested annual operating-cash total as the statement anchor.
2. Require every duration fact to match its accession, start date, end
   date, fiscal year, form, and USD unit.
3. Require the beginning and ending cash facts to match the same filing,
   fiscal year, form, filed date, and exact boundary dates.
4. Collapse only identical duplicates and reject missing, conflicting, or
   cross-filing facts.
5. Validate the Operating, Investing, and Financing section totals, then
   require those totals, plus the exchange-rate line where the profile has one,
   to reconcile exactly to the reported net change and require
   beginning cash plus that change to equal ending cash.
6. Return signed statement-display values, stable FinPath ids, SEC taxonomy
   tags and labels, roles, filing-index provenance, and retrieval status.
7. Keep Apple's exact presentation labels in accession-bound reviewed teaching
   content; Company Facts taxonomy labels do not substitute for filed labels.

Company Facts leaves out tags a company defined itself. Microsoft's statement has
four such lines, so for a profile that declares them the API also reads the XBRL
data file inside that same 10-K. Those facts must match the filing's CIK,
accession, form, fiscal year and dates, have no dimensions and be in USD, and the
statement must still add up exactly; otherwise it is unavailable. Each line's
`taxonomy` field (`us-gaap` or `msft`) says which kind of tag it has. A missing
line is never worked out from the others.

Free Cash Flow is not returned as a company-reported statement line. The web
lesson derives its selected simple convention as Operating Cash Flow minus the
absolute value of purchases of property, plant and equipment, after validating
both inputs against this statement contract. The evidence layer identifies the
inputs as reported and the result as FinPath-derived, and states that Free Cash
Flow is non-GAAP and definitions can vary.
