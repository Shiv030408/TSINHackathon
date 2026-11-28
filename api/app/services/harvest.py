"""Harvest prediction (T3).

Deterministic, no LLM. For each plot:

    expected_harvest_date = planted_on + CROP_CYCLE_DAYS[crop]
                            (jasmine rice: flowering in October + 30 days, see
                            PHOTOPERIOD_FLOWERING; sugarcane: first mill
                            crushing-season day >= planted + 300 days; rubber and
                            oil palm: next month of sales once mature, see
                            PERENNIAL_MATURITY_YEARS)
    yield_expected_kg     = area_rai * BASELINE_KG_PER_RAI[crop] * CONDITION_FACTOR[condition]
                            (perennials: one month, i.e. the yearly baseline / 12)
    yield low / high      = expected -/+ 15%
    forecast price        = market_prices row for that crop nearest the harvest date
                            (FALLBACK_PRICE_THB_PER_KG if there are no prices)
    income_thb            = yield_kg * price   (low / expected / high)

Public API (imported by T2 insights and T5 agent):

    predict(farmer_id, *, plots=None, market_prices=None, today=None) -> list[dict]
    demo_today(market_prices=None) -> date

"Today" for the demo: the seed data is anchored to a fixed date (90 days of price
history, then 60 days of forecast), so we never use the real clock by default.
demo_today() = DEMO_TODAY env var if set, else first market_prices date + 89 days
(the last day of history), else date.today().

Each dict matches `HarvestPrediction` in shared/contracts.md. If `plots` /
`market_prices` are not passed they are loaded through `app.data`.
"""

from __future__ import annotations

import csv
import logging
import os
from datetime import date, timedelta
from functools import lru_cache
from pathlib import Path
from typing import Any, Iterable

CROP_CYCLE_DAYS: dict[str, int] = {
    "jasmine_rice": 120,   # only used for crops not in PHOTOPERIOD_FLOWERING
    "cassava": 300,
    "sugarcane": 365,      # not used: see CANE_SEASON_MONTHS
    "maize": 120,          # Thai field-corn hybrids: 110-120 days to dry harvest
    "pineapple": 540,      # first crop: ~12 months to flower induction + ~6 to fruit
}

# Sugarcane can only be sold while the mills crush. FAOSTAT's monthly Thai
# sugarcane prices (app/datasets/faostat_thai_monthly_prices.csv, 2010-2025)
# exist only for November-May, and mostly December-April (Dec 14, Jan 16, Feb 14,
# Mar 14, Apr 10 of 86 months; none June-October). Cane needs about 10 months to
# mature, so: harvest = first day in Dec-Apr on or after planted + 300 days.
# Planted May -> March (10 months); planted October -> next December (14 months),
# matching Thai rainy-season and dry-season ("ข้ามแล้ง") cane.
CANE_SEASON_MONTHS = (12, 1, 2, 3, 4)
CANE_MIN_DAYS = 300

# Perennials are harvested all year once mature, so the "harvest" is the next
# month of sales: today + 30 days (or the maturity date for young trees), with a
# month's yield (yearly baseline / 12). Years to first harvest are standard Thai
# agronomy: rubber is tapped from about year 7, oil palm bears from year 3.
# Rubber's month of sales is weighted by rubber_month_index() (DOA monthly
# national output). Not modelled: oil palm's seasonality (no monthly Thai data
# found) and the value of the trees themselves.
PERENNIAL_MATURITY_YEARS: dict[str, int] = {"rubber": 7, "oil_palm": 3}
PERENNIAL_ROUND_DAYS = 30
KNOWN_CROPS = frozenset(CROP_CYCLE_DAYS) | frozenset(PERENNIAL_MATURITY_YEARS)

# Thai natural-rubber output by month, from the Department of Agriculture's Thai
# Rubber Statistics books (app/datasets/doa_rubber_production.csv): all of 2022,
# Jan-Mar 2020 and Jan-Jun 2026, plus yearly totals 2016-2025. Each month is
# divided by an average month of its year (2026: of 2025, the latest full year),
# averaged across years and scaled to a mean of 1. Output is highest in the
# cool dry season (Jan ~1.16) and lowest during leaf fall and early rains
# (Apr-Jun ~0.87). Jul-Dec rest on 2022 alone.
RUBBER_PRODUCTION_PATH = Path(__file__).resolve().parents[1] / "datasets" / "doa_rubber_production.csv"


@lru_cache(maxsize=1)
def rubber_month_index() -> dict[int, float]:
    """Calendar month -> share of an average month's rubber output (mean 1).
    All 1.0 if the dataset is missing or does not cover every month."""
    flat = {m: 1.0 for m in range(1, 13)}
    if not RUBBER_PRODUCTION_PATH.exists():
        return flat
    annual: dict[int, float] = {}
    monthly: list[tuple[int, int, float]] = []
    with RUBBER_PRODUCTION_PATH.open(encoding="utf-8") as f:
        for r in csv.DictReader(f):
            y, t = int(r["year"]), float(r["production_t"])
            if r["month"]:
                monthly.append((y, int(r["month"]), t))
            else:
                annual[y] = t
    ratios: dict[int, list[float]] = {m: [] for m in range(1, 13)}
    for y, m, t in monthly:
        base = annual.get(y) or annual.get(y - 1)
        if base:
            ratios[m].append(t / (base / 12))
    if any(not v for v in ratios.values()):
        return flat
    raw = {m: sum(v) / len(v) for m, v in ratios.items()}
    norm = sum(raw.values()) / 12
    return {m: round(v / norm, 3) for m, v in raw.items()}

# Hom Mali (KDML105) is photoperiod-sensitive: it flowers when days shorten in
# October, whatever the planting date, so "planted + 120 days" is wrong for it.
# Evidence: rice literature puts its flowering around October (critical day
# length met at the end of September); NABC farm-gate prices show the new crop
# arriving at the start of November (Hom Mali paddy fell from 17.90 to 14.20
# THB/kg on 2026-11-02).
#   flowering = max(flowering date of the planting year, planted_on + MIN_VEGETATIVE_DAYS)
#   harvest   = flowering + GRAIN_FILL_DAYS
# The 20 Oct date and 45-day minimum are assumptions consistent with that evidence;
# 30 days of grain filling is standard rice physiology.
PHOTOPERIOD_FLOWERING: dict[str, tuple[int, int]] = {"jasmine_rice": (10, 20)}
MIN_VEGETATIVE_DAYS = 45
GRAIN_FILL_DAYS = 30

# Checked against FAOSTAT national yields (app/datasets/faostat_thai_yields.csv,
# 2020-2024 mean) in tests/test_harvest_assets.py:
# - cassava 3,317 kg/rai -> 3,300 (was 3,500)
# - sugarcane 8,630 kg/rai -> 8,600 (was 11,000; 2020-21 droughts included)
# - rice: FAOSTAT's ~475 kg/rai is all rice, incl. irrigated dry-season crops.
#   Rain-fed Hom Mali in Isan yields less, so 400 stays (below the national mean).
# - maize 736 -> 740, pineapple 3,744 -> 3,700 (per crop)
# - rubber 218 -> 220 (dry rubber; priced as NABC unsmoked sheet, ~dry), oil palm
#   2,894 -> 2,900 (fresh fruit bunches):
#   both per rai per YEAR of tapped / bearing area.
BASELINE_KG_PER_RAI: dict[str, float] = {
    "jasmine_rice": 400.0,
    "cassava": 3300.0,
    "sugarcane": 8600.0,
    "maize": 740.0,
    "pineapple": 3700.0,
    "rubber": 220.0,
    "oil_palm": 2900.0,
}

CONDITION_FACTOR: dict[str, float] = {
    "good": 1.1,
    "average": 1.0,
    "poor": 0.8,
}

# Used only if market_prices has no rows for a crop (the seed has none for the
# newer crops). Maize, oil palm, rubber: NABC farm-gate mean, 27 Nov 2025 - 26 Nov
# 2026. Pineapple: FAOSTAT farm-gate mean, Feb 2024 - Jan 2025.
FALLBACK_PRICE_THB_PER_KG: dict[str, float] = {
    "jasmine_rice": 15.0,
    "cassava": 2.5,
    "sugarcane": 1.1,
    "maize": 9.6,
    "oil_palm": 7.5,
    "rubber": 74.0,
    "pineapple": 12.1,
}

log = logging.getLogger(__name__)

YIELD_SPREAD = 0.15
PRICE_HISTORY_DAYS = 90
# A real-price forecast whose latest data point is older than this says so on
# the card (pineapple and sugarcane: FAOSTAT's latest month is January 2025, and
# no newer Thai source was reachable).
STALE_PRICE_DAYS = 90

CROP_NAME_EN: dict[str, str] = {
    "jasmine_rice": "Jasmine rice",
    "cassava": "Cassava",
    "sugarcane": "Sugarcane",
    "maize": "Maize",
    "pineapple": "Pineapple",
    "rubber": "Rubber",
    "oil_palm": "Oil palm",
}

CROP_NAME_TH: dict[str, str] = {
    "jasmine_rice": "ข้าวหอมมะลิ",
    "cassava": "มันสำปะหลัง",
    "sugarcane": "อ้อย",
    "maize": "ข้าวโพดเลี้ยงสัตว์",
    "pineapple": "สับปะรด",
    "rubber": "ยางพารา",
    "oil_palm": "ปาล์มน้ำมัน",
}

THAI_MONTHS_SHORT = [
    "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
    "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค.",
]


def round_half_up(x: float) -> int:
    """Whole baht / kg, rounding .5 away from zero (Python's round() is banker's)."""
    return int(x + 0.5) if x >= 0 else -int(-x + 0.5)


def _to_date(value: Any) -> date:
    if isinstance(value, date):
        return value
    return date.fromisoformat(str(value)[:10])


def thai_date(d: date) -> str:
    """e.g. 2026-12-15 -> '15 ธ.ค. 2569' (Buddhist Era year)."""
    return f"{d.day} {THAI_MONTHS_SHORT[d.month - 1]} {d.year + 543}"


def demo_today(market_prices: Iterable[dict] | None = None) -> date:
    """Reference "today" for the demo (see module docstring). T2 should use this too."""
    env = os.getenv("DEMO_TODAY")
    if env:
        return _to_date(env)
    if market_prices is None:
        from app import data

        market_prices = data.get_market_prices()
    dates = [_to_date(r["date"]) for r in market_prices]
    if not dates:
        return date.today()
    return min(dates) + timedelta(days=PRICE_HISTORY_DAYS - 1)


def _add_years(d: date, years: int) -> date:
    try:
        return d.replace(year=d.year + years)
    except ValueError:  # 29 Feb
        return d.replace(year=d.year + years, day=28)


def harvest_date(crop: str, planted_on: Any, today: date | None = None) -> date:
    """Expected (next) harvest date. `today` only matters for perennials."""
    if crop not in KNOWN_CROPS:
        raise ValueError(f"UNKNOWN_CROP: {crop}")
    planted = _to_date(planted_on)
    if crop in PERENNIAL_MATURITY_YEARS:
        mature = _add_years(planted, PERENNIAL_MATURITY_YEARS[crop])
        today = today or date.today()
        return max(mature, today + timedelta(days=PERENNIAL_ROUND_DAYS))
    if crop == "sugarcane":
        d = planted + timedelta(days=CANE_MIN_DAYS)
        if d.month in CANE_SEASON_MONTHS:
            return d
        return date(d.year, 12, 1)  # May-November: wait for the mills to open
    if crop in PHOTOPERIOD_FLOWERING:
        month, day = PHOTOPERIOD_FLOWERING[crop]
        flowering = max(date(planted.year, month, day),
                        planted + timedelta(days=MIN_VEGETATIVE_DAYS))
        return flowering + timedelta(days=GRAIN_FILL_DAYS)
    return planted + timedelta(days=CROP_CYCLE_DAYS[crop])


def expected_yield_kg(crop: str, area_rai: float, condition: str,
                      month: int | None = None) -> float:
    """Yield of one harvest. Perennials: one month of the yearly yield; for rubber,
    weighted by that calendar `month`'s share of output (if given)."""
    if crop not in BASELINE_KG_PER_RAI:
        raise ValueError(f"UNKNOWN_CROP: {crop}")
    factor = CONDITION_FACTOR.get(condition, 1.0)
    per_harvest = BASELINE_KG_PER_RAI[crop]
    if crop in PERENNIAL_MATURITY_YEARS:
        per_harvest /= 12  # one month of a yearly yield
        if crop == "rubber" and month is not None:
            per_harvest *= rubber_month_index()[month]
    return float(area_rai) * per_harvest * factor


def nearest_price(crop: str, target: date, market_prices: Iterable[dict]) -> float:
    """Price for `crop` on the date closest to `target` (earlier date wins a tie)."""
    best: tuple[int, date, float] | None = None
    for row in market_prices:
        if row.get("crop") != crop:
            continue
        d = _to_date(row["date"])
        key = (abs((d - target).days), d, float(row["price_thb_per_kg"]))
        if best is None or key[:2] < best[:2]:
            best = key
    if best is None:
        return FALLBACK_PRICE_THB_PER_KG.get(crop, 0.0)
    return best[2]


def use_real_prices() -> bool:
    """Forecast prices come from app.services.price_model (real NABC farm-gate
    data) by default; USE_REAL_PRICES=false falls back to the seed's market_prices."""
    return os.getenv("USE_REAL_PRICES", "true").lower() in {"1", "true", "yes"}


def _real_price(crop: str, target: date, as_of: date
                ) -> tuple[float, float, float, date] | None:
    """(price, low, high, date of the latest price used) THB/kg from the trained
    model, or None to keep the seed."""
    if not use_real_prices():
        return None
    try:
        from app.services import price_model

        f = price_model.forecast(crop, target, as_of=as_of)
    except Exception as exc:  # missing/corrupt dataset must never break /harvest
        log.warning("real price model unavailable for %s: %s", crop, exc)
        return None
    if f is None:
        return None
    return f.price_thb_per_kg, f.low, f.high, f.as_of


def predict_plot(plot: dict, market_prices: Iterable[dict], today: date) -> dict:
    crop = plot["crop"]
    area = float(plot["area_rai"])
    h_date = harvest_date(crop, plot["planted_on"], today)
    # Perennials sell over the 30 days up to h_date: weight by the middle of them.
    sale_month = (h_date - timedelta(days=PERENNIAL_ROUND_DAYS // 2)).month
    y_exp = expected_yield_kg(crop, area, plot.get("condition", "average"), sale_month)
    y_low, y_high = y_exp * (1 - YIELD_SPREAD), y_exp * (1 + YIELD_SPREAD)
    price = round(nearest_price(crop, h_date, market_prices), 2)
    price_low = price_high = price
    data_as_of: date | None = None
    real = _real_price(crop, h_date, today)
    if real is not None:
        price, price_low, price_high, data_as_of = real
    stale = data_as_of is not None and (today - data_as_of).days > STALE_PRICE_DAYS

    yield_kg = {
        "low": round_half_up(y_low),
        "expected": round_half_up(y_exp),
        "high": round_half_up(y_high),
    }
    income = {
        "low": round_half_up(y_low * price_low),
        "expected": round_half_up(y_exp * price),
        "high": round_half_up(y_high * price_high),
    }

    days_left = (h_date - today).days
    name = CROP_NAME_TH.get(crop, crop)
    area_txt = f"{area:g}"
    if days_left > 0:
        when = f"อีก {days_left} วัน ({thai_date(h_date)})"
    elif days_left == 0:
        when = "วันนี้"
    else:
        when = f"ถึงกำหนดแล้วตั้งแต่ {thai_date(h_date)}"
    perennial = crop in PERENNIAL_MATURITY_YEARS
    explanation_th = (
        f"{name} {area_txt} ไร่ เก็บเกี่ยว{when} "
        + ("(ผลผลิต 1 เดือน) " if perennial else "")
        + f"คาดว่าได้ประมาณ {yield_kg['expected']:,} กก. "
        f"ราคาคาดการณ์ {price:.2f} บาท/กก. "
        f"รายได้ราว ฿{income['low']:,}–฿{income['high']:,}"
        + (f" (ข้อมูลราคาล่าสุด {THAI_MONTHS_SHORT[data_as_of.month - 1]} "
           f"{data_as_of.year + 543})" if stale else "")
    )

    if days_left > 0:
        when_en = f"in {days_left} days ({h_date.isoformat()})"
    elif days_left == 0:
        when_en = "today"
    else:
        when_en = f"overdue since {h_date.isoformat()}"
    explanation_en = (
        f"{area_txt} rai of {CROP_NAME_EN.get(crop, crop).lower()}, harvest {when_en}"
        + (" (one month of output). " if perennial else ". ")
        + f"Expect about {yield_kg['expected']:,} kg at a forecast "
        f"{price:.2f} THB/kg, income roughly ฿{income['low']:,}–฿{income['high']:,}"
        + (f" (latest price data: {data_as_of:%b %Y})" if stale else "")
    )

    return {
        "plot_id": str(plot["id"]),
        "crop": crop,
        "area_rai": area,
        "expected_harvest_date": h_date.isoformat(),
        "yield_kg": yield_kg,
        "forecast_price_thb_per_kg": price,
        "income_thb": income,
        "explanation_th": explanation_th,
        "explanation_en": explanation_en,
    }


def predict(
    farmer_id: str,
    *,
    plots: list[dict] | None = None,
    market_prices: list[dict] | None = None,
    today: date | None = None,
) -> list[dict]:
    """HarvestPrediction[] for every plot of `farmer_id`, soonest harvest first."""
    if plots is None or market_prices is None:
        from app import data  # T1's data access layer (Supabase or seed.json)

        if plots is None:
            plots = data.get_plots(farmer_id)
        if market_prices is None:
            market_prices = data.get_market_prices()

    today = today or demo_today(market_prices)
    plots = [p for p in plots if p.get("farmer_id", farmer_id) == farmer_id]
    preds = []
    for p in plots:
        try:
            preds.append(predict_plot(p, market_prices, today))
        except (KeyError, ValueError, TypeError) as exc:
            # One bad row (missing planted_on, unknown crop, null area...) must not
            # take down /harvest, /assets, insights and the voice agent with it.
            log.warning("Skipping plot %s: %s", p.get("id"), exc)
    preds.sort(key=lambda p: (p["expected_harvest_date"], p["plot_id"]))
    return preds
