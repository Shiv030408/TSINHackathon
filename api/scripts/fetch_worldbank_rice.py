"""Fetch World Bank Pink Sheet monthly Thai rice export prices.

Writes app/datasets/worldbank_thai_rice_monthly.csv (month, rice_thai_5pct,
rice_thai_25pct, rice_thai_a1; USD/tonne, FOB Bangkok), 1960-01 onwards.
Used for the *seasonal shape* of rice prices: it correlates 0.86 with NABC
Hom Mali farm-gate paddy over Nov 2025-Oct 2026, and NABC only has one year.

    cd api && python -m scripts.fetch_worldbank_rice
    cd api && python -m scripts.fetch_worldbank_rice --xlsx CMO-Historical-Data-Monthly.xlsx
"""

from __future__ import annotations

import argparse
import csv
import io
import re
from pathlib import Path

import httpx

PAGE = "https://www.worldbank.org/en/research/commodity-markets"
OUT = Path(__file__).resolve().parents[1] / "app" / "datasets" / "worldbank_thai_rice_monthly.csv"
SERIES = {"Rice, Thai 5%": "rice_thai_5pct", "Rice, Thai 25%": "rice_thai_25pct",
          "Rice, Thai A.1": "rice_thai_a1"}


def _xlsx_bytes() -> bytes:
    headers = {"User-Agent": "HarvestLens/0.1 (hackathon data import)"}
    page = httpx.get(PAGE, timeout=40, follow_redirects=True, headers=headers).text
    m = re.search(r'https?://thedocs\.worldbank\.org[^"]*CMO-Historical-Data-Monthly\.xlsx', page)
    if not m:
        raise SystemExit("monthly XLSX link not found on the World Bank page")
    return httpx.get(m.group(0), timeout=60, follow_redirects=True, headers=headers).content


def main(argv: list[str] | None = None) -> int:
    import openpyxl  # only needed for this import script

    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--xlsx", type=Path, help="parse a downloaded CMO-Historical-Data-Monthly.xlsx")
    args = ap.parse_args(argv)
    raw = args.xlsx.read_bytes() if args.xlsx else _xlsx_bytes()

    rows = list(openpyxl.load_workbook(io.BytesIO(raw), read_only=True, data_only=True)
                ["Monthly Prices"].iter_rows(values_only=True))
    hdr_i = next(i for i, r in enumerate(rows) if r and any(isinstance(c, str) and "Rice" in c for c in r))
    cols = {name: j for j, c in enumerate(rows[hdr_i]) if isinstance(c, str)
            for prefix, name in SERIES.items() if c.strip() == prefix}
    if len(cols) != len(SERIES):
        raise SystemExit(f"rice columns changed: found {sorted(cols)}")

    OUT.parent.mkdir(parents=True, exist_ok=True)
    n = 0
    with OUT.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["month", *SERIES.values()])
        for r in rows[hdr_i + 2:]:
            if not (r and isinstance(r[0], str) and re.fullmatch(r"\d{4}M\d{2}", r[0])):
                continue
            vals = [r[cols[name]] for name in SERIES.values()]
            w.writerow([r[0].replace("M", "-"), *["" if not isinstance(v, (int, float)) else v for v in vals]])
            n += 1
    print(f"wrote {n} months to {OUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
