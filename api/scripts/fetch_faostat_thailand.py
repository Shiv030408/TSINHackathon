"""Fetch FAOSTAT farm-gate prices and crop yields for Thailand.

Writes two files in app/datasets/ from FAOSTAT's free bulk downloads (Asia files,
no token needed):

  faostat_thai_monthly_prices.csv  month, series, price_thb_per_kg
      Monthly producer (farm-gate) prices, LCU/tonne / 1000. Series:
      faostat_paddy (all paddy rice, NOT Hom Mali), faostat_cassava (fresh roots),
      faostat_maize. About 2010 onwards, with gaps (e.g. most of 2021).
  faostat_thai_yields.csv          year, crop, yield_kg_per_ha, yield_kg_per_rai
      National yields (1 rai = 0.16 ha) for jasmine_rice (all rice), cassava,
      sugarcane.

price_model.py uses the monthly prices for long-horizon model choice and price
ranges; harvest.py's yield baselines are checked against the yields in tests.

    cd api && python -m scripts.fetch_faostat_thailand
    cd api && python -m scripts.fetch_faostat_thailand --zip-dir folder_with_the_two_zips
"""

from __future__ import annotations

import argparse
import csv
import io
import zipfile
from pathlib import Path

import httpx

BULK = "https://bulks-faostat.fao.org/production/"
PRICES_ZIP = "Prices_E_Asia.zip"
YIELDS_ZIP = "Production_Crops_Livestock_E_Asia.zip"
DATASETS = Path(__file__).resolve().parents[1] / "app" / "datasets"
PRICES_OUT = DATASETS / "faostat_thai_monthly_prices.csv"
YIELDS_OUT = DATASETS / "faostat_thai_yields.csv"

PRICE_ITEMS = {"Rice": "faostat_paddy", "Cassava, fresh": "faostat_cassava",
               "Maize (corn)": "faostat_maize"}
YIELD_ITEMS = {"Rice": "jasmine_rice", "Cassava, fresh": "cassava", "Sugar cane": "sugarcane"}
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August",
          "September", "October", "November", "December"]
RAI_PER_HA = 6.25


def _zip(name: str, zip_dir: Path | None) -> zipfile.ZipFile:
    if zip_dir is not None:
        return zipfile.ZipFile(zip_dir / name)
    headers = {"User-Agent": "HarvestLens/0.1 (hackathon data import)"}
    r = httpx.get(BULK + name, timeout=180, follow_redirects=True, headers=headers)
    r.raise_for_status()
    return zipfile.ZipFile(io.BytesIO(r.content))


def _rows(z: zipfile.ZipFile):
    """Thailand rows of the wide NOFLAG csv as dicts (header -> value)."""
    name = next(n for n in z.namelist() if n.endswith("_NOFLAG.csv"))
    with z.open(name) as raw:
        reader = csv.DictReader(io.TextIOWrapper(raw, encoding="latin-1"))
        for r in reader:
            if r["Area"] == "Thailand":
                yield r


def _years(r: dict) -> list[tuple[int, float]]:
    return [(int(k[1:]), float(v)) for k, v in r.items()
            if k.startswith("Y") and k[1:].isdigit() and v]


def monthly_prices(z: zipfile.ZipFile) -> list[tuple[str, str, float]]:
    out = []
    for r in _rows(z):
        series = PRICE_ITEMS.get(r["Item"])
        if series and r["Element"] == "Producer Price (LCU/tonne)" and r["Months"] in MONTHS:
            m = MONTHS.index(r["Months"]) + 1
            out += [(f"{y}-{m:02d}", series, round(v / 1000, 4)) for y, v in _years(r) if v > 0]
    return sorted(out, key=lambda t: (t[1], t[0]))


def yields(z: zipfile.ZipFile) -> list[tuple[int, str, float, float]]:
    out = []
    for r in _rows(z):
        crop = YIELD_ITEMS.get(r["Item"])
        if crop and r["Element"] == "Yield" and r["Unit"] == "kg/ha":
            out += [(y, crop, v, round(v / RAI_PER_HA, 1)) for y, v in _years(r) if v > 0]
    return sorted(out, key=lambda t: (t[1], t[0]))


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--zip-dir", type=Path, help="use already-downloaded bulk zips")
    args = ap.parse_args(argv)

    prices = monthly_prices(_zip(PRICES_ZIP, args.zip_dir))
    ylds = yields(_zip(YIELDS_ZIP, args.zip_dir))
    if not prices or not ylds:
        raise SystemExit("no Thailand rows found: FAOSTAT file layout may have changed")

    with PRICES_OUT.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["month", "series", "price_thb_per_kg"])
        w.writerows(prices)
    with YIELDS_OUT.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["year", "crop", "yield_kg_per_ha", "yield_kg_per_rai"])
        w.writerows(ylds)
    print(f"wrote {len(prices)} monthly prices -> {PRICES_OUT.name}, "
          f"{len(ylds)} yields -> {YIELDS_OUT.name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
