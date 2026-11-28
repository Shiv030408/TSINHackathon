"""Harvest prediction (T3).

Deterministic, no LLM. For each plot:

    expected_harvest_date = planted_on + CROP_CYCLE_DAYS[crop]
    yield_expected_kg     = area_rai * BASELINE_KG_PER_RAI[crop] * CONDITION_FACTOR[condition]
    yield low / high      = expected -/+ 15%
    forecast price        = market_prices row for that crop nearest the harvest date
                            (FALLBACK_PRICE_THB_PER_KG if there are no prices)
    income_thb            = yield_kg * price   (low / expected / high)

Public API (imported by T2 insights and T5 agent):

    predict(farmer_id, *, plots=None, market_prices=None, today=None) -> list[dict]

Each dict matches `HarvestPrediction` in shared/contracts.md. If `plots` /
`market_prices` are not passed they are loaded through `app.data`.
"""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any, Iterable

CROP_CYCLE_DAYS: dict[str, int] = {
    "jasmine_rice": 120,
    "cassava": 300,
    "sugarcane": 365,
}

BASELINE_KG_PER_RAI: dict[str, float] = {
    "jasmine_rice": 400.0,
    "cassava": 3500.0,
    "sugarcane": 11000.0,
}

CONDITION_FACTOR: dict[str, float] = {
    "good": 1.1,
    "average": 1.0,
    "poor": 0.8,
}

# Used only if market_prices has no rows for a crop.
FALLBACK_PRICE_THB_PER_KG: dict[str, float] = {
    "jasmine_rice": 15.0,
    "cassava": 2.5,
    "sugarcane": 1.1,
}

YIELD_SPREAD = 0.15

CROP_NAME_TH: dict[str, str] = {
    "jasmine_rice": "ข้าวหอมมะลิ",
    "cassava": "มันสำปะหลัง",
    "sugarcane": "อ้อย",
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


def harvest_date(crop: str, planted_on: Any) -> date:
    if crop not in CROP_CYCLE_DAYS:
        raise ValueError(f"UNKNOWN_CROP: {crop}")
    return _to_date(planted_on) + timedelta(days=CROP_CYCLE_DAYS[crop])


def expected_yield_kg(crop: str, area_rai: float, condition: str) -> float:
    if crop not in BASELINE_KG_PER_RAI:
        raise ValueError(f"UNKNOWN_CROP: {crop}")
    factor = CONDITION_FACTOR.get(condition, 1.0)
    return float(area_rai) * BASELINE_KG_PER_RAI[crop] * factor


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


def predict_plot(plot: dict, market_prices: Iterable[dict], today: date) -> dict:
    crop = plot["crop"]
    area = float(plot["area_rai"])
    h_date = harvest_date(crop, plot["planted_on"])
    y_exp = expected_yield_kg(crop, area, plot.get("condition", "average"))
    y_low, y_high = y_exp * (1 - YIELD_SPREAD), y_exp * (1 + YIELD_SPREAD)
    price = round(nearest_price(crop, h_date, market_prices), 2)

    yield_kg = {
        "low": round_half_up(y_low),
        "expected": round_half_up(y_exp),
        "high": round_half_up(y_high),
    }
    income = {
        "low": round_half_up(y_low * price),
        "expected": round_half_up(y_exp * price),
        "high": round_half_up(y_high * price),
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
    explanation_th = (
        f"{name} {area_txt} ไร่ เก็บเกี่ยว{when} "
        f"คาดว่าได้ประมาณ {yield_kg['expected']:,} กก. "
        f"ราคาคาดการณ์ {price:.2f} บาท/กก. "
        f"รายได้ราว ฿{income['low']:,}–฿{income['high']:,}"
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

    today = today or date.today()
    plots = [p for p in plots if p.get("farmer_id", farmer_id) == farmer_id]
    preds = [predict_plot(p, market_prices, today) for p in plots]
    preds.sort(key=lambda p: (p["expected_harvest_date"], p["plot_id"]))
    return preds
