"""Fetch NABC daily farm-gate prices and save app/datasets/nabc_farm_prices.csv.

    cd api && python -m scripts.fetch_nabc_prices              # live fetch
    cd api && python -m scripts.fetch_nabc_prices --html page.html   # from a saved page

The page keeps roughly the last 12 months, so re-running extends nothing: it
overwrites the file with the current window. Run it before a demo to refresh.
"""

from __future__ import annotations

import argparse
import sys
from collections import Counter
from pathlib import Path

import httpx

from app.services.nabc import DATASET_PATH, NABC_URL, NabcFormatError, parse_dashboard, write_csv


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--html", type=Path, help="parse a saved copy of the page instead of fetching")
    ap.add_argument("--out", type=Path, default=DATASET_PATH)
    args = ap.parse_args(argv)

    if args.html:
        html = args.html.read_text(encoding="utf-8")
    else:
        resp = httpx.get(NABC_URL, timeout=30, follow_redirects=True,
                         headers={"User-Agent": "HarvestLens/0.1 (hackathon data import)"})
        resp.raise_for_status()
        html = resp.text

    try:
        points = parse_dashboard(html)
    except NabcFormatError as exc:
        print(f"NABC page format not recognised: {exc}", file=sys.stderr)
        return 1

    path = write_csv(points, args.out)
    per_product = Counter(p.product for p in points)
    first, last = min(p.date for p in points), max(p.date for p in points)
    print(f"wrote {len(points)} rows to {path} ({first} .. {last})")
    for prod, n in sorted(per_product.items()):
        print(f"  {prod:15s} {n} days")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
