"""Fetch FAOSTAT farm-gate prices and crop yields for Thailand.

Writes two files in app/datasets/ from FAOSTAT's free bulk downloads (Asia files,
no token needed):

  faostat_thai_monthly_prices.csv  month, series, price_thb_per_kg
      Monthly producer (farm-gate) prices, LCU/tonne / 1000. Series:
      faostat_paddy (all paddy rice, NOT Hom Mali), faostat_cassava (fresh roots),
      faostat_maize, faostat_sugarcane, faostat_rubber (natural rubber, primary
      forms), faostat_oil_palm (fresh fruit bunches), faostat_pineapple. About
      2010 onwards (oil palm 2018), with gaps (e.g. most of 2021).
  faostat_thai_yields.csv          year, crop, yield_kg_per_ha, yield_kg_per_rai
      National yields (1 rai = 0.16 ha) for jasmine_rice (all rice), cassava,
      sugarcane, maize, rubber, oil_palm, pineapple (per year for the
      perennials rubber and oil palm).
  faostat_thai_livestock_prices.csv  year, species, price_thb_per_kg_live
      Annual farm-gate live-weight ("biological") producer prices for cattle,
      buffalo, pig, chicken, duck. Used by assets.py for cattle, buffalo, pigs.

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
LIVESTOCK_OUT = DATASETS / "faostat_thai_livestock_prices.csv"
LIVESTOCK_ITEMS = {
    "Meat of cattle with the bone, fresh or chilled (biological)": "cattle",
    "Meat of buffalo, fresh or chilled (biological)": "buffalo",
    "Meat of pig with the bone, fresh or chilled (biological)": "pig",
    "Meat of chickens, fresh or chilled (biological)": "chicken",
    "Meat of ducks, fresh or chilled (biological)": "duck",
}

PRICE_ITEMS = {"Rice": "faostat_paddy", "Cassava, fresh": "faostat_cassava",
               "Maize (corn)": "faostat_maize", "Sugar cane": "faostat_sugarcane",
               "Natural rubber in primary forms": "faostat_rubber",
               "Oil palm fruit": "faostat_oil_palm", "Pineapples": "faostat_pineapple"}
YIELD_ITEMS = {"Rice": "jasmine_rice", "Cassava, fresh": "cassava", "Sugar cane": "sugarcane",
               "Maize (corn)": "maize", "Natural rubber in primary forms": "rubber",
               "Oil palm fruit": "oil_palm", "Pineapples": "pineapple"}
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


def livestock_prices(z: zipfile.ZipFile) -> list[tuple[int, str, float]]:
    out = []
    for r in _rows(z):
        species = LIVESTOCK_ITEMS.get(r["Item"])
        if (species and r["Element"] == "Producer Price (LCU/tonne)"
                and r["Months"] == "Annual value"):
            out += [(y, species, round(v / 1000, 3)) for y, v in _years(r) if v > 0]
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

    prices_zip = _zip(PRICES_ZIP, args.zip_dir)
    prices = monthly_prices(prices_zip)
    livestock = livestock_prices(prices_zip)
    ylds = yields(_zip(YIELDS_ZIP, args.zip_dir))
    if not prices or not ylds or not livestock:
        raise SystemExit("no Thailand rows found: FAOSTAT file layout may have changed")

    with LIVESTOCK_OUT.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["year", "species", "price_thb_per_kg_live"])
        w.writerows(livestock)

    with PRICES_OUT.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["month", "series", "price_thb_per_kg"])
        w.writerows(prices)
    with YIELDS_OUT.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["year", "crop", "yield_kg_per_ha", "yield_kg_per_rai"])
        w.writerows(ylds)
    print(f"wrote {len(prices)} monthly prices -> {PRICES_OUT.name}, "
          f"{len(ylds)} yields -> {YIELDS_OUT.name}, "
          f"{len(livestock)} livestock prices -> {LIVESTOCK_OUT.name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
