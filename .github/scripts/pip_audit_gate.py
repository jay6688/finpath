"""Fail when pip-audit found a high or critical vulnerability.

pip-audit reports every finding without a severity. This looks each one up in
the public OSV database (GitHub's advisory rating). A finding whose severity is
unknown also fails: not knowing is not the same as safe.
"""

import json
import sys
import urllib.request
from pathlib import Path


OSV_URL = "https://api.osv.dev/v1/vulns/"
BLOCKING = {"HIGH", "CRITICAL", "UNKNOWN"}


def severity(ids: list[str]) -> str:
    for advisory in (item for item in ids if item.startswith("GHSA-")):
        try:
            with urllib.request.urlopen(OSV_URL + advisory, timeout=30) as response:
                rating = json.load(response).get("database_specific", {}).get("severity")
        except OSError as error:
            print(f"Could not look up {advisory}: {error}")
            continue
        if rating:
            return rating.upper()
    return "UNKNOWN"


def main(report: Path) -> int:
    # A missing or broken report raises here, so a crashed audit never looks clean.
    packages = json.loads(report.read_text(encoding="utf-8"))["dependencies"]
    checked = [package for package in packages if "version" in package]
    if not checked:
        print("The report lists no packages.")
        return 1

    findings = {
        (package["name"], package["version"], finding["id"]): finding
        for package in checked
        for finding in package["vulns"]
    }
    blocking = 0
    for (name, version, advisory), finding in sorted(findings.items()):
        rating = severity([advisory, *finding.get("aliases", [])])
        blocking += rating in BLOCKING
        fixed = ", ".join(finding["fix_versions"]) or "no fix yet"
        print(f"{rating:<9} {name} {version}  {advisory}  fixed in: {fixed}")
    print(f"{len(checked)} packages checked, {len(findings)} findings, {blocking} blocking.")
    return 1 if blocking else 0


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1])))
