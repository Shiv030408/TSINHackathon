"""Farmer-entered harvest income = quantity_kg × price (deterministic)."""

from __future__ import annotations

import math

from app.services import nabc


def _round_baht(value: float) -> int:
    return int(math.floor(value + 0.5) if value >= 0 else math.ceil(value - 0.5))


def calculate_income(
    crop: str,
    quantity_kg: float,
    price_thb_per_kg: float | None = None,
) -> dict:
    if quantity_kg <= 0:
        raise ValueError("QUANTITY_MUST_BE_POSITIVE")

    price_source = "farmer"
    price_date = None
    low = high = None
    price = price_thb_per_kg

    if price is None:
        point = nabc.latest_point(crop)
        if point is None or point.price_thb_per_kg is None:
            raise ValueError("NO_PRICE_AVAILABLE")
        q = nabc.quote_dict(point)
        price = float(q["price_thb_per_kg"])
        price_source = "nabc"
        price_date = q["date"]
        low = q.get("low_thb_per_kg")
        high = q.get("high_thb_per_kg")
    elif price <= 0:
        raise ValueError("PRICE_MUST_BE_POSITIVE")
    else:
        # Still attach NABC range for context when available (not used in calc).
        point = nabc.latest_point(crop)
        if point is not None and point.price_thb_per_kg is not None:
            q = nabc.quote_dict(point)
            price_date = q["date"]
            low = q.get("low_thb_per_kg")
            high = q.get("high_thb_per_kg")

    income = _round_baht(float(quantity_kg) * float(price))
    return {
        "crop": crop,
        "quantity_kg": quantity_kg,
        "price_thb_per_kg": round(float(price), 4),
        "income_thb": income,
        "price_source": price_source,
        "price_date": price_date,
        "reference_low_thb_per_kg": low,
        "reference_high_thb_per_kg": high,
    }
