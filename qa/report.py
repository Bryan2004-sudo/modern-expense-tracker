"""Build a self-contained, shareable HTML report from actual pytest JUnit XML.

No test outcomes are manufactured; a missing/invalid XML file is displayed as
"not available" and the GitHub workflow separately fails the quality gate.
"""

from __future__ import annotations

import argparse
import html
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

CSS = """
:root{font-family:Inter,system-ui,-apple-system,Segoe UI,sans-serif;color:#1c2b3c;background:#f3f6fa}
*{box-sizing:border-box}body{max-width:1130px;margin:0 auto;padding:42px 24px 70px}
h1{font-size:2.1rem;margin:0 0 7px}header p{color:#5c6878;margin:0 0 26px}
.meta{font-size:13px;color:#6c7888}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:13px;margin:25px 0 30px}
.metric{background:white;padding:21px;border:1px solid #e0e5ec;border-radius:14px}
.metric b{font-size:31px;display:block;font-variant-numeric:tabular-nums}.metric span{font-size:13px;color:#617085}
.metric.passed b{color:#087953}.metric.failed b{color:#b82d3c}.metric.skipped b{color:#91611d}
main{background:white;border:1px solid #e0e5ec;border-radius:14px;overflow:hidden}
table{border-collapse:collapse;width:100%;font-size:13px}th,td{padding:13px 15px;border-bottom:1px solid #edf0f3;text-align:left;vertical-align:top}
th{background:#edf2f8;color:#4f5d70;letter-spacing:.05em;font-size:11px;text-transform:uppercase}
td:nth-child(2){overflow-wrap:anywhere;max-width:640px}tr:last-child td{border:0}
.status{font-weight:700}.status.passed{color:#087953}.status.failed,.status.error{color:#b82d3c}.status.skipped{color:#91611d}
pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f7f8fa;padding:14px;border-radius:9px;max-height:350px;overflow:auto}
details{padding:0 20px 20px}summary{cursor:pointer;font-weight:600}.note{margin-top:25px;color:#59677a;font-size:13px}
"""


def parse(xml_path: Path) -> tuple[list[dict[str, str]], str | None]:
    if not xml_path.exists():
        return [], "No JUnit XML report was created. Check the pytest step log."
    try:
        root = ET.parse(xml_path).getroot()
        rows: list[dict[str, str]] = []
        for case in root.iter("testcase"):
            issue = next((child for child in case if child.tag in {"failure", "error", "skipped"}), None)
            status = issue.tag if issue is not None else "passed"
            rows.append(
                {
                    "name": case.get("name", "Unnamed test"),
                    "suite": case.get("classname", "pytest"),
                    "seconds": case.get("time", "0"),
                    "status": status,
                    "reason": (issue.get("message", "") + "\n" + (issue.text or "")).strip() if issue is not None else "",
                }
            )
        return rows, None
    except (ET.ParseError, OSError) as exc:
        return [], f"Could not read JUnit XML: {exc}"


def write_report(xml_path: Path, output: Path, markdown: Path, scope: str = "baseline") -> None:
    rows, problem = parse(xml_path)
    counts = {name: sum(row["status"] == name for row in rows) for name in ("passed", "failure", "error", "skipped")}
    total = len(rows)
    failed = counts["failure"] + counts["error"]
    status = (
        "NOT RUN" if problem else "FAILED" if failed else
        "PARTIAL (SKIPPED TESTS)" if counts["skipped"] else
        "PASSED" if total else "NO TESTS"
    )
    timestamp = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    table = "\n".join(
        "<tr><td><span class='status {status}'>{label}</span></td><td>{name}</td><td>{suite}</td><td>{seconds}s</td></tr>".format(
            status=html.escape(row["status"]),
            label=html.escape("failed" if row["status"] == "failure" else row["status"]),
            name=html.escape(row["name"]),
            suite=html.escape(row["suite"]),
            seconds=html.escape(row["seconds"]),
        )
        for row in rows
    )
    failures = "\n".join(
        "<details><summary>{}</summary><pre>{}</pre></details>".format(
            html.escape(f"{row['suite']} :: {row['name']}"), html.escape(row["reason"])
        )
        for row in rows if row["status"] in {"failure", "error", "skipped"}
    )
    notice = f"<p>{html.escape(problem)}</p>" if problem else ""
    metrics = [
        ("Cases", total, ""), ("Passed", counts["passed"], "passed"),
        ("Failed / Error", failed, "failed"), ("Skipped", counts["skipped"], "skipped"),
    ]
    cards = "".join(
        f'<div class="metric {style}"><b>{value}</b><span>{html.escape(title)}</span></div>'
        for title, value, style in metrics
    )
    scope_note = (
        "Integration tests target the real Express authentication middleware, Prisma, a disposable PostgreSQL database, "
        "and the Firebase Auth emulator. Emulator tokens are not production signature verification. "
        "Only executed test outcomes count as evidence."
        if scope == "integration" else
        "Source-review tests inspect repository files. HTTP tests run the real Express middleware/router with a test-only "
        "authenticated identity for validation tests; no PostgreSQL CRUD or Firebase token-signature validation is claimed."
    )
    report = f"""<!doctype html><html lang="en"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Ledgerly | Pytest QA Results</title><style>{CSS}</style></head><body>
<header><p class="meta">LEDGERLY / QUALITY ENGINEERING / PYTEST</p>
<h1>Automated API Test Report</h1><p>Actual test run: {status} · {timestamp}</p></header>
<div class="grid">{cards}</div><main>{notice}<table><thead>
<tr><th>Result</th><th>Test case</th><th>Module</th><th>Duration</th></tr></thead><tbody>{table}</tbody></table>
</main>{failures}<p class="note">{html.escape(scope_note)}</p></body></html>"""
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(report, encoding="utf-8")

    md = [
        "## Ledgerly pytest QA results",
        "",
        f"**Status:** {status}  ",
        f"**Generated:** {timestamp}  ",
        f"**Cases:** {total} | **Passed:** {counts['passed']} | **Failed/Error:** {failed} | **Skipped:** {counts['skipped']}",
        "",
    ]
    if problem:
        md.extend([f"**Warning:** {problem}", ""])
    if failed:
        md.extend(["### Failed checks", ""])
        for row in rows:
            if row["status"] in {"failure", "error"}:
                md.append(f"- `{row['suite']}::{row['name']}`")
    md.append("Pytest XML and an HTML report are available under this run's artifacts.")
    markdown.parent.mkdir(parents=True, exist_ok=True)
    markdown.write_text("\n".join(md) + "\n", encoding="utf-8")
    print(f"Report: {status}, {total} cases, {counts['passed']} passed, {failed} failed, {counts['skipped']} skipped")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("xml", type=Path)
    parser.add_argument("--html", required=True, type=Path)
    parser.add_argument("--summary", required=True, type=Path)
    parser.add_argument("--scope", choices=("baseline", "integration"), default="baseline")
    args = parser.parse_args()
    write_report(args.xml, args.html, args.summary, args.scope)


if __name__ == "__main__":
    main()
