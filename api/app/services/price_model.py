"""Farm-gate price forecasting trained on real data (T3).

Data
- NABC daily farm-gate medians (app/datasets/nabc_farm_prices.csv): Hom Mali
  paddy and fresh cassava, ~1 year. Gives the current level and recent trend.
- World Bank Pink Sheet Thai 5% rice, monthly since 1960
  (app/datasets/worldbank_thai_rice_monthly.csv). Gives the seasonal shape;
  OAE multi-year farm-gate history is geo-blocked outside Thailand.

Models (each uses only data up to the forecast origin)
- naive:    price(t+h) = price(t)
- drift:    price(t) + damped recent slope * h
- seasonal: price(t) * (S[month(t+h)] / S[month(t)]) ** k   (rice only)
  S = month-of-year index from World Bank 2011-2025 (price / centred 12-month
  mean). k scales export-price swings up to farm-gate swings.

`backtest()` scores every model with rolling origins on the NABC series and
`best_model()` picks per crop and horizon, conservatively: only naive/drift are
eligible (see AUTO_SELECT) and drift must beat naive by MIN_GAIN_PCT points. `forecast()` returns
the chosen model's price with a range from its backtest error.

    cd api && python -m app.services.price_model     # prints the backtest table
"""

from __future__ import annotations

import csv
import math
import statistics as st
from dataclasses import dataclass
from datetime import date, timedelta
from functools import lru_cache
from pathlib import Path
from typing import Callable

from app.services.nabc import DATASET_PATH as NABC_PATH, load_daily

WB_PATH = NABC_PATH.parent / "worldbank_thai_rice_monthly.csv"

SEASON_YEARS = ("2011-01", "2025-12")
DRIFT_WINDOW_DAYS = 60
DRIFT_DAMPING = 0.5          # use half the recent slope: trends rarely persist fully
DRIFT_MIN_DAYS = 30          # need this much recent history, else fall back to naive
DRIFT_MAX_CHANGE = 0.25      # cap the total drift at +/-25% of the last price
SEASONAL_K = (1.0, 2.0, 3.0)  # candidate amplitude multipliers (export -> farm-gate)
HORIZONS = (30, 60, 90)
MIN_HISTORY_DAYS = 60
# A model replaces naive only if its backtest MAPE is at least this many points lower.
MIN_GAIN_PCT = 0.5
# Seasonal models are scored but never auto-selected: on 2011-2025 World Bank data,
# with the index built only from the prior 10 years, seasonal did NOT beat naive
# (1-3 months ahead: 3.69/5.68/7.14% vs 3.55/5.62/7.01%). Its edge on the one
# NABC year came from choosing k on that same year.
AUTO_SELECT = {"naive", "drift"}
ORIGIN_STEP_DAYS = 7

Series = list[tuple[date, float]]


# ---------------------------------------------------------------- data

@lru_cache(maxsize=1)
def worldbank_monthly() -> dict[str, float]:
    if not WB_PATH.exists():
        return {}
    out = {}
    with WB_PATH.open(encoding="utf-8") as f:
        for r in csv.DictReader(f):
            if r["rice_thai_5pct"]:
                out[r["month"]] = float(r["rice_thai_5pct"])
    return out


@lru_cache(maxsize=1)
def seasonal_index() -> dict[int, float]:
    """Calendar month -> mean(price / centred 12-month mean), normalised to mean 1."""
    wb = worldbank_monthly()
    keys = sorted(k for k in wb if SEASON_YEARS[0] <= k <= SEASON_YEARS[1])
    if len(keys) < 36:
        return {m: 1.0 for m in range(1, 13)}
    vals = [wb[k] for k in keys]
    ratios: dict[int, list[float]] = {m: [] for m in range(1, 13)}
    for i in range(6, len(keys) - 6):
        ratios[int(keys[i][5:])].append(vals[i] / st.mean(vals[i - 6:i + 6]))
    raw = {m: st.mean(v) for m, v in ratios.items()}
    norm = st.mean(raw.values())
    return {m: v / norm for m, v in raw.items()}


@lru_cache(maxsize=4)
def daily(crop: str) -> tuple[tuple[date, float], ...]:
    return tuple(load_daily(crop, NABC_PATH))


# ---------------------------------------------------------------- models

def _upto(series: Series, origin: date) -> Series:
    return [p for p in series if p[0] <= origin]


def naive(hist: Series, origin: date, target: date, crop: str) -> float:
    return hist[-1][1]


def drift(hist: Series, origin: date, target: date, crop: str) -> float:
    window = [p for p in hist if p[0] > origin - timedelta(days=DRIFT_WINDOW_DAYS)]
    last = hist[-1][1]
    span = (window[-1][0] - window[0][0]).days if len(window) >= 2 else 0
    if span < DRIFT_MIN_DAYS:
        return last  # too little history: a few days of noise is not a trend
    slope = (window[-1][1] - window[0][1]) / span
    change = DRIFT_DAMPING * slope * (target - origin).days
    cap = DRIFT_MAX_CHANGE * last
    return last + max(-cap, min(cap, change))


def seasonal_factory(k: float) -> Callable[[Series, date, date, str], float]:
    def seasonal(hist: Series, origin: date, target: date, crop: str) -> float:
        s = seasonal_index()
        if crop != "jasmine_rice":
            return hist[-1][1]
        ratio = s[target.month] / s[hist[-1][0].month]
        return hist[-1][1] * ratio ** k
    seasonal.__name__ = f"seasonal_k{k:g}"
    return seasonal


def models_for(crop: str) -> dict[str, Callable[[Series, date, date, str], float]]:
    ms = {"naive": naive, "drift": drift}
    if crop == "jasmine_rice" and worldbank_monthly():
        for k in SEASONAL_K:
            f = seasonal_factory(k)
            ms[f.__name__] = f
    return ms


# ---------------------------------------------------------------- backtest

@dataclass(frozen=True)
class Score:
    crop: str
    model: str
    horizon_days: int
    mape_pct: float
    n: int


def _actual_near(series: Series, target: date, tol_days: int = 4) -> float | None:
    best = min(series, key=lambda p: abs((p[0] - target).days), default=None)
    if best is None or abs((best[0] - target).days) > tol_days:
        return None
    return best[1]


def backtest(crop: str, series: Series | None = None,
             horizons: tuple[int, ...] = HORIZONS) -> list[Score]:
    """Rolling-origin MAPE for every model at every horizon (no look-ahead)."""
    series = list(series if series is not None else daily(crop))
    if len(series) < MIN_HISTORY_DAYS:
        return []
    first, last = series[0][0], series[-1][0]
    scores = []
    for name, model in models_for(crop).items():
        for h in horizons:
            errs = []
            origin = first + timedelta(days=MIN_HISTORY_DAYS)
            while origin + timedelta(days=h) <= last:
                hist = _upto(series, origin)
                target = origin + timedelta(days=h)
                actual = _actual_near(series, target)
                if hist and actual:
                    pred = model(hist, origin, target, crop)
                    errs.append(abs(pred - actual) / actual * 100)
                origin += timedelta(days=ORIGIN_STEP_DAYS)
            if errs:
                scores.append(Score(crop, name, h, round(st.mean(errs), 2), len(errs)))
    return scores


@lru_cache(maxsize=8)
def best_model(crop: str, horizon_days: int) -> tuple[str, float]:
    """(model name, MAPE %) with the lowest backtest error at the nearest horizon."""
    scores = backtest(crop)
    if not scores:
        return "naive", 15.0
    h = min({s.horizon_days for s in scores}, key=lambda x: abs(x - horizon_days))
    at_h = {s.model: s.mape_pct for s in scores if s.horizon_days == h}
    base = at_h.get("naive", 15.0)
    best = min((m for m in at_h if m in AUTO_SELECT), key=lambda m: at_h[m], default="naive")
    if best != "naive" and at_h[best] > base - MIN_GAIN_PCT:
        best = "naive"
    return best, at_h.get(best, base)


# ---------------------------------------------------------------- forecast

@dataclass(frozen=True)
class Forecast:
    crop: str
    target: date
    price_thb_per_kg: float
    low: float
    high: float
    model: str
    backtest_mape_pct: float
    as_of: date


def forecast(crop: str, target: date, as_of: date | None = None) -> Forecast | None:
    """Price for `crop` on `target`, from real data up to `as_of` (default: latest).

    The range is +/- the chosen model's backtest MAPE (beyond 90 days it widens
    with sqrt(horizon/90)). None if there is no data for the crop.
    """
    series = list(daily(crop))
    if not series:
        return None
    as_of = as_of or series[-1][0]
    hist = _upto(series, as_of)
    if not hist:
        return None
    h = max(0, (target - as_of).days)
    name, mape = best_model(crop, h)
    model = models_for(crop).get(name, naive)
    price = model(hist, as_of, target, crop) if h else hist[-1][1]
    band = mape / 100 * (math.sqrt(h / 90) if h > 90 else 1.0)
    return Forecast(crop, target, round(price, 2), round(price * (1 - band), 2),
                    round(price * (1 + band), 2), name, mape, hist[-1][0])


def _main() -> None:
    print("seasonal index (World Bank Thai 5%, 2011-2025):",
          " ".join(f"{m}:{v:.3f}" for m, v in seasonal_index().items()))
    for crop in ("jasmine_rice", "cassava"):
        rows = backtest(crop)
        print(f"\n{crop}: {len(daily(crop))} days of NABC data")
        for h in HORIZONS:
            line = sorted((s for s in rows if s.horizon_days == h), key=lambda s: s.mape_pct)
            print(f"  {h:>3}d  " + "   ".join(f"{s.model} {s.mape_pct:.1f}% (n={s.n})" for s in line)
                  + f"   -> chosen: {best_model(crop, h)[0]}")


if __name__ == "__main__":
    _main()
