import re
from typing import Any


ACCESSION_PATTERN = re.compile(r"^\d{10}-\d{2}-\d{6}$")


FILING_FILE_PATTERN = re.compile(r"^[A-Za-z0-9_-]+\.xml$")


def build_filing_index_url(cik: str, accession: str) -> str:
    """Build the stable EDGAR filing index URL from identifiers only.

    The URL deliberately does not guess the primary document filename, which is
    company-controlled and cannot be derived reliably from ticker or form type.
    """

    return f"{_filing_directory_url(cik, accession)}/{accession}-index.htm"


def build_filing_file_url(cik: str, accession: str, file_name: str) -> str:
    """Build the URL of one reviewed data file inside a filing."""

    if not FILING_FILE_PATTERN.fullmatch(file_name):
        raise ValueError("Invalid SEC filing data file name")
    return f"{_filing_directory_url(cik, accession)}/{file_name}"


def require_company_facts_cik(
    company_facts: dict[str, Any], expected_cik: str, error: type[Exception]
) -> None:
    """Raise `error` unless a Company Facts file belongs to the expected company."""

    try:
        file_cik = str(int(company_facts["cik"])).zfill(10)
    except (KeyError, TypeError, ValueError):
        raise error("Company Facts does not contain a valid company CIK.") from None
    if file_cik != expected_cik.zfill(10):
        raise error("Company Facts does not match the reviewed company CIK.")


def _filing_directory_url(cik: str, accession: str) -> str:
    normalized_cik = cik.strip().zfill(10)
    if not normalized_cik.isdigit() or len(normalized_cik) != 10:
        raise ValueError("CIK must contain ten digits")
    if not ACCESSION_PATTERN.fullmatch(accession):
        raise ValueError(
            "Invalid SEC accession; expected ##########-##-######"
        )

    cik_directory = str(int(normalized_cik))
    accession_directory = accession.replace("-", "")
    return (
        "https://www.sec.gov/Archives/edgar/data/"
        f"{cik_directory}/{accession_directory}"
    )
