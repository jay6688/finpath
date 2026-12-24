"""Read a company's own tagged lines from one filing's XBRL data file.

SEC Company Facts leaves out tags a company defines itself (for example
Microsoft's "Sales of investments"). Those lines exist only in the data file
that is part of the filing. This module turns that file into a small JSON
object: who filed it, for which year, and the annual USD facts under the
company's own tags. It keeps whole-company facts only, never a segment's.
"""

from datetime import date
from typing import Any
import xml.etree.ElementTree as ElementTree


XBRLI = "{http://www.xbrl.org/2003/instance}"
XSI_NIL = "{http://www.w3.org/2001/XMLSchema-instance}nil"
DEI_PREFIX = "{http://xbrl.sec.gov/dei/"
USD_MEASURE = "iso4217:USD"


class FilingXbrlError(ValueError):
    pass


def parse_filing_facts(xml: bytes, *, namespace: str) -> dict[str, Any]:
    """Return the filing's identity and its own-tag annual facts, or fail."""
    # SEC data files have no DTD; refusing one also refuses entity tricks.
    if b"<!DOCTYPE" in xml or b"<!ENTITY" in xml:
        raise FilingXbrlError("The filing's XBRL data file must not contain a DTD.")
    try:
        root = ElementTree.fromstring(xml)
    except ElementTree.ParseError as error:
        raise FilingXbrlError("The filing's XBRL data file is not valid XML.") from error

    periods = _whole_company_periods(root)
    usd_units = {
        unit.get("id")
        for unit in root.iter(f"{XBRLI}unit")
        if [(item.text or "").strip() for item in unit.iter(f"{XBRLI}measure")]
        == [USD_MEASURE]
        and unit.find(f"{XBRLI}divide") is None
    }
    own_tag = f"{{{namespace}}}"
    identity: dict[str, set[str]] = {}
    facts: dict[str, list[dict[str, Any]]] = {}

    for element in root:
        text = (element.text or "").strip()
        if element.tag.startswith(DEI_PREFIX):
            identity.setdefault(element.tag.split("}")[1], set()).add(text)
            continue
        period = periods.get(element.get("contextRef", ""))
        if (
            not element.tag.startswith(own_tag)
            or period is None
            or element.get("unitRef") not in usd_units
            or element.get(XSI_NIL) == "true"
        ):
            continue
        try:
            value = int(text)
        except ValueError:
            continue
        facts.setdefault(element.tag.split("}")[1], []).append(
            {"start": period[0], "end": period[1], "val": value}
        )

    return {
        "cik": _single(identity, "EntityCentralIndexKey").zfill(10),
        "form": _single(identity, "DocumentType"),
        "fiscalYear": int(_single(identity, "DocumentFiscalYearFocus")),
        "fiscalPeriod": _single(identity, "DocumentFiscalPeriodFocus"),
        "periodEnd": _single(identity, "DocumentPeriodEndDate"),
        "facts": facts,
    }


def _whole_company_periods(root: ElementTree.Element) -> dict[str, tuple[str, str]]:
    """Durations of contexts that describe the whole company (no dimensions)."""
    periods: dict[str, tuple[str, str]] = {}
    for context in root.iter(f"{XBRLI}context"):
        if (
            context.find(f"{XBRLI}entity/{XBRLI}segment") is not None
            or context.find(f"{XBRLI}scenario") is not None
        ):
            continue
        start = context.findtext(f"{XBRLI}period/{XBRLI}startDate")
        end = context.findtext(f"{XBRLI}period/{XBRLI}endDate")
        context_id = context.get("id")
        if not (start and end and context_id):
            continue
        try:
            periods[context_id] = (
                date.fromisoformat(start.strip()).isoformat(),
                date.fromisoformat(end.strip()).isoformat(),
            )
        except ValueError:
            continue
    return periods


def _single(identity: dict[str, set[str]], name: str) -> str:
    values = identity.get(name, set())
    if len(values) != 1 or not next(iter(values)):
        raise FilingXbrlError(f"The filing's XBRL data file needs exactly one {name}.")
    return next(iter(values))
