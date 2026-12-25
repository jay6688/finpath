from typing import Protocol

from app.domain.balance_sheet import (
    BalanceSheetUnavailableError,
    extract_balance_sheet,
)
from app.domain.cash_flow_statement import (
    CashFlowStatementUnavailableError,
    extract_cash_flow_statement,
    filing_data_for,
)
from app.domain.company_registry import SupportedCompany, require_supported_company
from app.domain.earnings_per_share import (
    EarningsPerShareUnavailableError,
    extract_earnings_per_share,
)
from app.domain.income_statement import (
    IncomeStatementUnavailableError,
    extract_income_statement,
)
from app.domain.revenue import extract_annual_revenue
from app.domain.shares_outstanding import (
    SharesOutstandingUnavailableError,
    extract_shares_outstanding,
)
from app.schemas.company import (
    CompanyBalanceSheetResponse,
    CompanyCashFlowStatementResponse,
    CompanyIdentity,
    CompanyIncomeStatementResponse,
    CompanyOverviewResponse,
    CompanyEarningsPerShareResponse,
    CompanySharesOutstandingResponse,
    DataState,
    DataStatus,
    MetricMetadata,
    NewerAnnualFiling,
    ReportedSharesOutstandingFact,
)
from app.services.sec.client import SecPayload


class CompanyNotFoundError(LookupError):
    pass


class SecDataSource(Protocol):
    async def get_company_facts(self, cik: str) -> SecPayload: ...

    async def get_filing_facts(
        self, cik: str, accession: str, file_name: str, xbrl_namespace: str
    ) -> SecPayload: ...


class CompanyOverviewService:
    def __init__(self, sec: SecDataSource) -> None:
        self.sec = sec

    async def get_overview(self, ticker: str) -> CompanyOverviewResponse:
        company = _resolve_company(ticker)
        facts_payload = await self.sec.get_company_facts(company.cik)
        revenue = extract_annual_revenue(
            facts_payload.payload,
            cik=company.cik,
            profile=company.revenue_profile,
        )

        return CompanyOverviewResponse(
            company=CompanyIdentity(
                ticker=company.ticker,
                name=company.display_name,
                cik=company.cik,
            ),
            metric=MetricMetadata(
                id="revenue",
                label="Revenue",
                currency="USD",
                taxonomyTag=revenue.taxonomy_tag,
            ),
            series=revenue.facts,
            newerAnnualFiling=(
                NewerAnnualFiling(
                    filedAt=revenue.newer_annual_filing.filed_at,
                    accession=revenue.newer_annual_filing.accession,
                )
                if revenue.newer_annual_filing is not None
                else None
            ),
            dataStatus=DataStatus(
                state=facts_payload.state,
                retrievedAt=facts_payload.retrieved_at,
            ),
        )

    async def get_income_statement(
        self,
        ticker: str,
        fiscal_year: int,
    ) -> CompanyIncomeStatementResponse:
        company = _resolve_company(ticker)
        if not company.is_reviewed("income_statement", fiscal_year):
            raise IncomeStatementUnavailableError(
                "Income statement profile for "
                f"CIK {company.cik} FY{fiscal_year} is unavailable."
            )
        facts_payload = await self.sec.get_company_facts(company.cik)
        statement = extract_income_statement(
            facts_payload.payload,
            cik=company.cik,
            fiscal_year=fiscal_year,
        )

        return CompanyIncomeStatementResponse(
            company=CompanyIdentity(
                ticker=company.ticker,
                name=company.display_name,
                cik=company.cik,
            ),
            statement=statement,
            dataStatus=DataStatus(
                state=facts_payload.state,
                retrievedAt=facts_payload.retrieved_at,
            ),
        )

    async def get_cash_flow_statement(
        self,
        ticker: str,
        fiscal_year: int,
    ) -> CompanyCashFlowStatementResponse:
        company = _resolve_company(ticker)
        if not company.is_reviewed("cash_flow", fiscal_year):
            raise CashFlowStatementUnavailableError(
                "Cash flow statement profile for "
                f"CIK {company.cik} FY{fiscal_year} is unavailable."
            )
        facts_payload = await self.sec.get_company_facts(company.cik)
        state = facts_payload.state
        filing_facts = None
        data_file = filing_data_for(cik=company.cik, fiscal_year=fiscal_year)
        if data_file is not None:
            filing_payload = await self.sec.get_filing_facts(
                company.cik,
                data_file.accession,
                data_file.file_name,
                data_file.namespace,
            )
            filing_facts = filing_payload.payload
            # The totals come from Company Facts, so its state is shown, unless
            # the filing data could only be served stale.
            if filing_payload.state == DataState.STALE:
                state = DataState.STALE
        statement = extract_cash_flow_statement(
            facts_payload.payload,
            cik=company.cik,
            fiscal_year=fiscal_year,
            filing_facts=filing_facts,
        )

        return CompanyCashFlowStatementResponse(
            company=CompanyIdentity(
                ticker=company.ticker,
                name=company.display_name,
                cik=company.cik,
            ),
            statement=statement,
            dataStatus=DataStatus(
                state=state,
                retrievedAt=facts_payload.retrieved_at,
            ),
        )

    async def get_balance_sheet(
        self,
        ticker: str,
        fiscal_year: int,
    ) -> CompanyBalanceSheetResponse:
        company = _resolve_company(ticker)
        if not company.is_reviewed("balance_sheet", fiscal_year):
            raise BalanceSheetUnavailableError(
                "Balance Sheet profile for "
                f"CIK {company.cik} FY{fiscal_year} is unavailable."
            )
        facts_payload = await self.sec.get_company_facts(company.cik)
        statement = extract_balance_sheet(
            facts_payload.payload,
            cik=company.cik,
            fiscal_year=fiscal_year,
        )

        return CompanyBalanceSheetResponse(
            company=CompanyIdentity(
                ticker=company.ticker,
                name=company.display_name,
                cik=company.cik,
            ),
            statement=statement,
            dataStatus=DataStatus(
                state=facts_payload.state,
                retrievedAt=facts_payload.retrieved_at,
            ),
        )

    async def get_earnings_per_share(
        self,
        ticker: str,
        fiscal_year: int,
    ) -> CompanyEarningsPerShareResponse:
        company = _resolve_company(ticker)
        if not company.is_reviewed("earnings_per_share", fiscal_year):
            raise EarningsPerShareUnavailableError(
                "Earnings per share profile for "
                f"CIK {company.cik} FY{fiscal_year} is unavailable."
            )
        facts_payload = await self.sec.get_company_facts(company.cik)
        statement = extract_earnings_per_share(
            facts_payload.payload,
            cik=company.cik,
            fiscal_year=fiscal_year,
        )
        return CompanyEarningsPerShareResponse(
            company=CompanyIdentity(
                ticker=company.ticker,
                name=company.display_name,
                cik=company.cik,
            ),
            statement=statement,
            dataStatus=DataStatus(
                state=facts_payload.state,
                retrievedAt=facts_payload.retrieved_at,
            ),
        )

    async def get_shares_outstanding(
        self,
        ticker: str,
        fiscal_year: int,
    ) -> CompanySharesOutstandingResponse:
        company = _resolve_company(ticker)
        if not company.is_reviewed("shares_outstanding", fiscal_year):
            raise SharesOutstandingUnavailableError(
                "Shares-outstanding profile for "
                f"CIK {company.cik} FY{fiscal_year} is unavailable."
            )
        facts_payload = await self.sec.get_company_facts(company.cik)
        shares = extract_shares_outstanding(
            facts_payload.payload,
            cik=company.cik,
            fiscal_year=fiscal_year,
        )
        return CompanySharesOutstandingResponse(
            company=CompanyIdentity(
                ticker=company.ticker,
                name=company.display_name,
                cik=company.cik,
            ),
            fact=ReportedSharesOutstandingFact(
                evidenceKind=shares.evidence_kind,
                id=shares.id,
                fiscalYear=shares.fiscal_year,
                asOfDate=shares.as_of_date,
                form=shares.form,
                filedAt=shares.filed_at,
                accession=shares.accession,
                sourceUrl=shares.source_url,
                taxonomyNamespace=shares.taxonomy_namespace,
                taxonomyTag=shares.taxonomy_tag,
                taxonomyLabel=shares.taxonomy_label,
                reportedLabel=shares.reported_label,
                value=shares.value,
                unit=shares.unit,
            ),
            dataStatus=DataStatus(
                state=facts_payload.state,
                retrievedAt=facts_payload.retrieved_at,
            ),
        )


def _resolve_company(ticker: str) -> SupportedCompany:
    """The registry holds the reviewed CIK. Each statement then checks that the
    Company Facts file it reads carries that same CIK."""
    try:
        return require_supported_company(ticker)
    except LookupError as error:
        raise CompanyNotFoundError(str(error)) from error
