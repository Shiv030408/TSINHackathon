"""Fetch the Thai Tapioca Trade Association's monthly cassava root price.

Writes app/datasets/ttta_cassava_monthly.csv (month, price_thb_per_kg): the
domestic price of fresh roots at 25% starch, the same basis as NABC's
"cassava25" series. Over Nov 2025-Oct 2026 the two agree within 2.3% on average,
so price_model.py uses TTTA months to extend NABC's cassava history backwards
(NABC daily data only starts 2025-11-24).

TTTA publishes the table as a PDF chart; this script needs `pdftotext`
(poppler) on PATH, or a text dump made with `pdftotext -layout`.

    cd api && python -m scripts.fetch_ttta_cassava
    cd api && python -m scripts.fetch_ttta_cassava --text root_price.txt
"""

from __future__ import annotations

import argparse
import csv
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

import httpx

PDF_URL = "https://www.tapiocathai.org/Graph/domestice%20root%20price.pdf"
OUT = Path(__file__).resolve().parents[1] / "app" / "datasets" / "ttta_cassava_monthly.csv"
ROW = re.compile(r"^\s*(20\d\d)((?:\s+[\d,]{3,6}){1,13})\s*$")


def parse(text: str) -> list[tuple[str, float]]:
    """Year rows look like `2025 2,230 2,190 ... 2,380 2,122`: 12 months then the
    annual average. The current year has fewer months and no average."""
    out = []
    for line in text.splitlines():
        m = ROW.match(line)
        if not m:
            continue
        year = int(m.group(1))
        vals = [float(v.replace(",", "")) for v in m.group(2).split()]
        if len(vals) == 13:
            vals = vals[:12]
        for i, thb_per_tonne in enumerate(vals):
            if not 500 <= thb_per_tonne <= 10_000:
                raise SystemExit(f"implausible price {thb_per_tonne} THB/t in {year}: "
                                 "check the PDF layout or units")
            out.append((f"{year}-{i + 1:02d}", round(thb_per_tonne / 1000, 4)))
    return sorted(out)


def _pdf_text() -> str:
    exe = shutil.which("pdftotext")
    if not exe:
        raise SystemExit("pdftotext not found: install poppler or pass --text")
    headers = {"User-Agent": "HarvestLens/0.1 (hackathon data import)"}
    pdf = httpx.get(PDF_URL, timeout=60, follow_redirects=True, headers=headers)
    pdf.raise_for_status()
    with tempfile.TemporaryDirectory() as d:
        p = Path(d) / "root_price.pdf"
        p.write_bytes(pdf.content)
        return subprocess.run([exe, "-layout", str(p), "-"], capture_output=True,
                              check=True, text=True, encoding="utf-8").stdout


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--text", type=Path, help="pdftotext -layout output to parse")
    args = ap.parse_args(argv)
    text = args.text.read_text(encoding="utf-8") if args.text else _pdf_text()
    rows = parse(text)
    if len(rows) < 12:
        raise SystemExit(f"only {len(rows)} months parsed: check the PDF layout")
    with OUT.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["month", "price_thb_per_kg"])
        w.writerows(rows)
    print(f"wrote {len(rows)} months ({rows[0][0]}..{rows[-1][0]}) -> {OUT.name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
