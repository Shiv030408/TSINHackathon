"""NABC farm-gate prices (T3, real data).

Source: https://www.nabc.go.th/dashboard/farm-prices — the National Agricultural
Big Data Center dashboard publishing the Office of Agricultural Economics' daily
prices paid to farmers at major buying markets (median, low, high, n markets).
No key or login. The data is embedded in the page as Nuxt "devalue" JSON inside
<script id="__NUXT_DATA__">, under `farm-prices-detail.products[].series[]`.

This module only parses; scripts/fetch_nabc_prices.py does the network call and
writes app/datasets/nabc_farm_prices.csv, which price_model.py reads.
"""

from __future__ import annotations

import csv
import json
import re
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Any

NABC_URL = "https://www.nabc.go.th/dashboard/farm-prices"
DATASET_PATH = Path(__file__).resolve().parents[1] / "datasets" / "nabc_farm_prices.csv"

# NABC product key -> (our crop id or None, divisor to get THB/kg)
PRODUCT_MAP: dict[str, tuple[str | None, float]] = {
    "rice_hommali": ("jasmine_rice", 1000.0),  # Hom Mali 105 paddy, THB/tonne
    "cassava25": ("cassava", 1.0),             # fresh cassava root, 25% starch, THB/kg
    "maize145": ("maize", 1.0),
    "palm_ffb15": ("oil_palm", 1.0),
    "rubber_sheet3": ("rubber", 1.0),
}

CSV_FIELDS = ["date", "product", "crop", "unit", "median", "low", "high", "n_markets",
              "price_thb_per_kg"]


@dataclass(frozen=True)
class PricePoint:
    date: date
    product: str
    crop: str | None
    unit: str
    median: float
    low: float | None
    high: float | None
    n_markets: int | None

    @property
    def price_thb_per_kg(self) -> float | None:
        if self.crop is None:
            return None
        return round(self.median / PRODUCT_MAP[self.product][1], 4)


class NabcFormatError(ValueError):
    """The page no longer looks like the format this parser understands."""


_NUXT_RE = re.compile(r'<script[^>]*id="__NUXT_DATA__"[^>]*>(.*?)</script>', re.S)
_WRAPPERS = {"Reactive", "ShallowReactive", "Ref", "ShallowRef", "EmptyRef", "EmptyShallowRef"}


def _revive(payload: list[Any], start: int = 0) -> Any:
    """Decode Nuxt/devalue reference-encoded JSON (index pointers into one array),
    starting at payload[start]. Shared and cyclic references resolve once."""
    memo: dict[int, Any] = {}

    def at(i: int) -> Any:
        if i in memo:
            return memo[i]
        memo[i] = None  # placeholder: breaks reference cycles
        v = payload[i]
        if isinstance(v, list):
            if len(v) == 2 and isinstance(v[0], str) and v[0] in _WRAPPERS:
                out = at(v[1]) if isinstance(v[1], int) else v[1]
            elif v and isinstance(v[0], str) and v[0] in ("Date",):
                out = v[1]
            elif v and isinstance(v[0], str) and v[0] in ("Set",):
                out = [at(x) for x in v[1:]]
            else:
                out = [at(x) if isinstance(x, int) else x for x in v]
        elif isinstance(v, dict):
            out = {k: (at(x) if isinstance(x, int) else x) for k, x in v.items()}
        else:
            out = v
        memo[i] = out
        return out

    return at(start)


def _find(obj: Any, key: str) -> Any:
    if isinstance(obj, dict):
        if key in obj:
            return obj[key]
        for v in obj.values():
            hit = _find(v, key)
            if hit is not None:
                return hit
    elif isinstance(obj, list):
        for v in obj:
            hit = _find(v, key)
            if hit is not None:
                return hit
    return None


def parse_dashboard(html: str) -> list[PricePoint]:
    """All daily points for every product on the dashboard page."""
    m = _NUXT_RE.search(html)
    if not m:
        raise NabcFormatError("no __NUXT_DATA__ script on the page")
    try:
        payload = json.loads(m.group(1))
        # Decode only the price block: the whole page state nests too deep to
        # revive recursively, and we need nothing else from it.
        holder = next((v for v in payload
                       if isinstance(v, dict) and "farm-prices-detail" in v), None)
        if holder is None:
            raise NabcFormatError("farm-prices-detail missing")
        ref = holder["farm-prices-detail"]
        detail = _revive(payload, ref) if isinstance(ref, int) else ref
    except (ValueError, IndexError, RecursionError) as exc:
        raise NabcFormatError(f"cannot decode __NUXT_DATA__: {exc}") from exc
    products = detail.get("products") if isinstance(detail, dict) else None
    if products is None:
        products = _find(detail, "products")
    if not products:
        raise NabcFormatError("farm-prices-detail.products missing")

    points: list[PricePoint] = []
    for prod in products:
        key = prod.get("key")
        unit = prod.get("unit_en") or ""
        crop = PRODUCT_MAP.get(key, (None, 1.0))[0]
        for s in prod.get("series") or []:
            try:
                d = date.fromisoformat(str(s["d"])[:10])
                med = float(s["med"])
            except (KeyError, TypeError, ValueError):
                continue
            if med <= 0:
                continue
            points.append(PricePoint(
                date=d, product=key, crop=crop, unit=unit, median=med,
                low=float(s["lo"]) if s.get("lo") is not None else None,
                high=float(s["hi"]) if s.get("hi") is not None else None,
                n_markets=int(s["n"]) if s.get("n") is not None else None,
            ))
    if not points:
        raise NabcFormatError("no usable price points")
    # Guard against a silent unit change on the two crops we model.
    for p in points:
        if p.product == "rice_hommali" and p.unit != "THB/tonne":
            raise NabcFormatError(f"rice unit changed to {p.unit!r}")
        if p.product == "cassava25" and p.unit != "THB/kg":
            raise NabcFormatError(f"cassava unit changed to {p.unit!r}")
    points.sort(key=lambda p: (p.product, p.date))
    return points


def write_csv(points: list[PricePoint], path: Path = DATASET_PATH) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=CSV_FIELDS)
        w.writeheader()
        for p in points:
            w.writerow({
                "date": p.date.isoformat(), "product": p.product, "crop": p.crop or "",
                "unit": p.unit, "median": p.median, "low": p.low, "high": p.high,
                "n_markets": p.n_markets,
                "price_thb_per_kg": "" if p.price_thb_per_kg is None else p.price_thb_per_kg,
            })
    return path


def load_daily(crop: str, path: Path = DATASET_PATH) -> list[tuple[date, float]]:
    """[(date, THB/kg median)] for one of our crops, oldest first. [] if no file."""
    if not path.exists():
        return []
    rows = []
    with path.open(encoding="utf-8") as f:
        for r in csv.DictReader(f):
            if r["crop"] == crop and r["price_thb_per_kg"]:
                rows.append((date.fromisoformat(r["date"]), float(r["price_thb_per_kg"])))
    rows.sort()
    return rows


# Display helpers for FairPrice (never invent prices — empty list if missing).
SOURCE_URL = NABC_URL
SOURCE_LABEL = "NABC farm-prices dashboard"
# National series: dashboard publishes median/low/high across buying markets.
MARKET_TH = "ราคาที่เกษตรกรขายได้ (มัธยฐาน NABC)"
MARKET_EN = "NABC farm-gate median"
PROVINCE_TH = "ประเทศไทย"
PROVINCE_EN = "Thailand"

PRODUCT_LABEL_TH: dict[str, str] = {
    "rice_hommali": "ข้าวเปลือกเจ้าหอมมะลิ 105",
    "cassava25": "มันสำปะหลังสด เชื้อแป้ง 25%",
    "maize145": "ข้าวโพดเลี้ยงสัตว์ ความชื้น 14.5%",
    "palm_ffb15": "ปาล์มน้ำมัน",
    "rubber_sheet3": "ยางพาราแผ่นดิบ ชั้น 3",
}
PRODUCT_LABEL_EN: dict[str, str] = {
    "rice_hommali": "Hom Mali 105 paddy",
    "cassava25": "Fresh cassava root 25% starch",
    "maize145": "Maize 14.5% moisture",
    "palm_ffb15": "Oil palm FFB",
    "rubber_sheet3": "Unsmoked rubber sheet, grade 3",
}


def load_points(crop: str, path: Path = DATASET_PATH) -> list[PricePoint]:
    """Full PricePoint rows for a crop, oldest first."""
    if not path.exists():
        return []
    out: list[PricePoint] = []
    with path.open(encoding="utf-8") as f:
        for r in csv.DictReader(f):
            if r.get("crop") != crop:
                continue
            try:
                out.append(
                    PricePoint(
                        date=date.fromisoformat(r["date"]),
                        product=r["product"],
                        crop=r["crop"] or None,
                        unit=r["unit"],
                        median=float(r["median"]),
                        low=float(r["low"]) if r.get("low") not in (None, "") else None,
                        high=float(r["high"]) if r.get("high") not in (None, "") else None,
                        n_markets=int(r["n_markets"]) if r.get("n_markets") not in (None, "") else None,
                    )
                )
            except (KeyError, TypeError, ValueError):
                continue
    out.sort(key=lambda p: p.date)
    return out


def latest_point(crop: str, path: Path = DATASET_PATH) -> PricePoint | None:
    pts = load_points(crop, path)
    return pts[-1] if pts else None


def quote_dict(p: PricePoint) -> dict[str, Any]:
    """API-shaped row for FairPrice market list. Prices are real NABC values only."""
    per_kg = p.price_thb_per_kg
    low_kg = (
        round(p.low / PRODUCT_MAP[p.product][1], 4)
        if p.low is not None and p.product in PRODUCT_MAP
        else None
    )
    high_kg = (
        round(p.high / PRODUCT_MAP[p.product][1], 4)
        if p.high is not None and p.product in PRODUCT_MAP
        else None
    )
    return {
        "crop": p.crop,
        "product": p.product,
        "product_name_th": PRODUCT_LABEL_TH.get(p.product, p.product),
        "product_name_en": PRODUCT_LABEL_EN.get(p.product, p.product),
        "market_th": MARKET_TH,
        "market_en": MARKET_EN,
        "province_th": PROVINCE_TH,
        "province_en": PROVINCE_EN,
        "price_thb_per_kg": per_kg,
        "low_thb_per_kg": low_kg,
        "high_thb_per_kg": high_kg,
        "price_raw": p.median,
        "unit_raw": p.unit,
        "unit": "บาท/กก.",
        "date": p.date.isoformat(),
        "n_markets": p.n_markets,
        "source": SOURCE_LABEL,
        "source_url": SOURCE_URL,
        "period": "daily",
    }


def market_quotes(
    crop: str | None = None,
    *,
    limit: int = 14,
    path: Path = DATASET_PATH,
) -> list[dict[str, Any]]:
    """Newest-first quotes.

    - ``crop`` set: up to ``limit`` history rows for that crop.
    - ``crop`` None: one latest quote per mapped crop (ignore ``limit`` depth).
    """
    if crop:
        crops = [crop]
        per_crop = max(1, limit)
    else:
        crops = sorted({c for c, _ in PRODUCT_MAP.values() if c})
        per_crop = 1
    rows: list[dict[str, Any]] = []
    for c in crops:
        if not c:
            continue
        pts = load_points(c, path)
        if not pts:
            continue
        for p in reversed(pts[-per_crop:]):
            rows.append(quote_dict(p))
    return rows


def try_refresh_from_network(timeout: float = 25.0) -> int:
    """Fetch live dashboard and overwrite CSV. Returns row count, or -1 on failure."""
    import httpx

    try:
        resp = httpx.get(
            NABC_URL,
            timeout=timeout,
            follow_redirects=True,
            headers={"User-Agent": "HarvestLens/0.1 (hackathon fairprice)"},
        )
        resp.raise_for_status()
        points = parse_dashboard(resp.text)
        write_csv(points)
        return len(points)
    except Exception:
        return -1
