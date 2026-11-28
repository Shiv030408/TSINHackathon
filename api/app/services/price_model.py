"""Farm-gate price forecasting trained on real data (T3).

Data
- NABC daily farm-gate medians (app/datasets/nabc_farm_prices.csv): Hom Mali
  paddy and fresh cassava, ~1 year. Gives the current level and recent trend.
- World Bank Pink Sheet Thai 5% rice, monthly since 1960
  (app/datasets/worldbank_thai_rice_monthly.csv). Gives the seasonal shape.
- NABC also has maize (14.5% moisture), oil palm fresh fruit bunches (15% oil)
  and unsmoked rubber sheet grade 3 (ยางแผ่นดิบ, what smallholders sell), ~1 year each.
- FAOSTAT monthly farm-gate prices for Thailand, 2010 to January 2025
  (app/datasets/faostat_thai_monthly_prices.csv): all paddy rice, fresh
  cassava, maize, natural rubber, oil palm fruit (2018 on), pineapple and
  sugarcane. 15 years of history for long-horizon model choice and price
  ranges. Pineapple and sugarcane have no NABC series, so their forecasts are
  made from the FAOSTAT months alone (see `history()` and `_use_long()`).
- Thai Tapioca Trade Association monthly root price, 25% starch, 2023 onwards
  (app/datasets/ttta_cassava_monthly.csv). Same basis as NABC cassava (within
  2.3% on the 12 overlapping months), so it extends NABC's cassava history back
  before 2025-11-24 (see `history()`), and adds long-history test data.

Long history (`long_ratios()`): NABC only supports backtests up to 90 days, but
cassava is often sold ~7 months ahead. Beyond 90 days the model is chosen on the
FAOSTAT/TTTA monthly series instead, and every range is at least the 10th-90th
percentile of actual/forecast at that horizon over those years (an 80% range).
FAOSTAT paddy is NOT Hom Mali: its seasonal shape peaks in Oct-Dec and made Hom
Mali forecasts worse on NABC (30 d: 4.9% vs 4.3% naive), so it is only used for
the size of price swings, never their direction.

Models (each uses only data up to the forecast origin)
- naive:    price(t+h) = price(t)
- drift:    price(t) + damped recent slope * h
- revert:   price(t) * e^(-h/365) + mean(last 3 years) * (1 - e^(-h/365))
  Farm prices swing for a year or two and come back (pineapple: 2.9 THB/kg in
  2018, 11.1 in 2020, 4.9 in 2017). Only for crops whose forecast history covers
  3 years (cassava via TTTA, pineapple, sugarcane), and only chosen on the long
  history. Tested with no look-ahead on the FAOSTAT series, 18-24 months ahead
  it beat naive for pineapple (64 vs 71%, 62 vs 92%), cassava (23 vs 30%,
  22 vs 32%), maize and oil palm, and lost for rubber and paddy; the per-horizon
  choice below keeps naive wherever it does not win.
- seasonal: price(t) * (S[month(t+h)] / S[month(t)]) ** k   (rice only)
  S = month-of-year index from World Bank 2011-2025 (price / centred 12-month
  mean). k scales export-price swings up to farm-gate swings.

`backtest()` scores every model with rolling origins on the NABC series and
`best_model()` picks per crop and horizon, conservatively: only naive/drift (and
revert, on the long history) are eligible (see AUTO_SELECT) and drift must beat naive by MIN_GAIN_PCT points. `forecast()` returns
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
FAOSTAT_PATH = NABC_PATH.parent / "faostat_thai_monthly_prices.csv"
TTTA_PATH = NABC_PATH.parent / "ttta_cassava_monthly.csv"

# Long monthly series per crop. Each is tested on its own (never spliced together).
LONG_HISTORY = {"jasmine_rice": ("faostat_paddy",),
                "cassava": ("faostat_cassava", "ttta_cassava"),
                "maize": ("faostat_maize",),
                "rubber": ("faostat_rubber",),
                "oil_palm": ("faostat_oil_palm",),
                "pineapple": ("faostat_pineapple",),
                "sugarcane": ("faostat_sugarcane",)}
# Seasonal (month-of-year) factors were re-tested on every FAOSTAT series with
# no look-ahead and did not win consistently (maize/rubber a little better at
# 90-270 days but worse at 30; oil palm and pineapple worse), so they stay off.
# Monthly series on the same basis as NABC, used to extend NABC history backwards.
SPLICE = {"cassava": "ttta_cassava"}
# A forecast whose latest data point is older than this measures its horizon from
# that point, not from as_of (pineapple and sugarcane: FAOSTAT ends 2025-01).
STALE_DAYS = 7
RANGE_QUANTILES = (0.10, 0.90)   # 80% of past outcomes fall inside the range
MIN_LONG_SAMPLES = 30
LONG_MIN_HORIZON_DAYS = 15       # shorter than this, the NABC backtest band is used alone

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
REVERT_YEARS = 3          # long-run level = mean of the last 3 years
REVERT_TAU_DAYS = 365     # half the gap to that level closes in ~8 months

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


@lru_cache(maxsize=8)
def monthly(series: str) -> tuple[tuple[date, float], ...]:
    """[(15th of the month, THB/kg)] for a long monthly series, oldest first."""
    rows: list[tuple[date, float]] = []
    if series == "ttta_cassava":
        path, pick = TTTA_PATH, None
    else:
        path, pick = FAOSTAT_PATH, series
    if not path.exists():
        return ()
    with path.open(encoding="utf-8") as f:
        for r in csv.DictReader(f):
            if (pick is None or r["series"] == pick) and r["price_thb_per_kg"]:
                y, m = r["month"].split("-")
                rows.append((date(int(y), int(m), 15), float(r["price_thb_per_kg"])))
    return tuple(sorted(rows))


@lru_cache(maxsize=4)
def history(crop: str) -> tuple[tuple[date, float], ...]:
    """NABC daily prices, preceded by same-basis monthly points from before NABC
    starts (cassava: TTTA). This is what forecasts are made from; backtests on
    NABC use `daily()` only. Crops with no NABC series (pineapple, sugarcane)
    use their first long monthly series instead."""
    nabc = daily(crop)
    if not nabc and LONG_HISTORY.get(crop):
        return monthly(LONG_HISTORY[crop][0])
    extra = monthly(SPLICE[crop]) if crop in SPLICE else ()
    first = nabc[0][0] if nabc else date.max
    return tuple(p for p in extra if p[0] < first) + nabc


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


def _span_ok(hist: Series, origin: date) -> bool:
    return bool(hist) and (origin - hist[0][0]).days >= REVERT_YEARS * 365 - 31


def revert(hist: Series, origin: date, target: date, crop: str) -> float:
    last = hist[-1][1]
    if not _span_ok(hist, origin):
        return last  # not enough history for a long-run level: same as naive
    window = [p for d, p in hist if d > origin - timedelta(days=REVERT_YEARS * 365)]
    k = math.exp(-(target - origin).days / REVERT_TAU_DAYS)
    return last * k + st.mean(window) * (1 - k)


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
    ms = {"naive": naive, "drift": drift, "revert": revert}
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


def _quantile(xs: list[float], p: float) -> float:
    xs = sorted(xs)
    i = (len(xs) - 1) * p
    lo = int(i)
    hi = min(lo + 1, len(xs) - 1)
    return xs[lo] + (xs[hi] - xs[lo]) * (i - lo)


@lru_cache(maxsize=64)
def long_ratios(crop: str, model_name: str, horizon_days: int) -> tuple[float, ...]:
    """actual / forecast for `model_name` at `horizon_days`, from every monthly
    origin in the crop's long series (no look-ahead: each forecast sees only the
    months up to its origin). Empty if there is no long history."""
    model = {"naive": naive, "drift": drift, "revert": revert}.get(model_name)
    if model is None:
        return ()
    out = []
    for series in LONG_HISTORY.get(crop, ()):
        pts = list(monthly(series))
        for i in range(2, len(pts)):
            origin = pts[i][0]
            target = origin + timedelta(days=horizon_days)
            actual = _actual_near(pts, target, tol_days=16)
            if actual:
                out.append(actual / model(pts[:i + 1], origin, target, crop))
    return tuple(out)


def _long_mape(crop: str, model_name: str, horizon_days: int) -> float | None:
    r = long_ratios(crop, model_name, horizon_days)
    if len(r) < MIN_LONG_SAMPLES:
        return None
    return round(st.mean(abs(1 / x - 1) for x in r) * 100, 2)


def _bucket(horizon_days: int) -> int:
    """Long-history horizons are compared in whole months (cache-friendly)."""
    return max(30, round(horizon_days / 30) * 30)


def _use_long(crop: str, horizon_days: int) -> bool:
    """True when the long monthly history, not NABC, should score the models: the
    horizon is past what NABC can test, or the crop has no NABC series at all."""
    beyond = horizon_days > max(HORIZONS) + LONG_MIN_HORIZON_DAYS or not daily(crop)
    return beyond and _long_mape(crop, "naive", _bucket(horizon_days)) is not None


@lru_cache(maxsize=16)
def best_model(crop: str, horizon_days: int) -> tuple[str, float]:
    """(model name, MAPE %) with the lowest backtest error at the nearest horizon.

    Up to 90 days (plus a little) this is the NABC daily backtest. Beyond that,
    NABC has no evidence, so the choice is made on the long monthly history at
    that horizon, with the same "must beat naive by MIN_GAIN_PCT" rule. Crops
    without NABC data always use the long history."""
    if _use_long(crop, horizon_days):
        h = _bucket(horizon_days)
        candidates = set(AUTO_SELECT)
        series = history(crop)
        if series and _span_ok(list(series), series[-1][0]):
            candidates.add("revert")   # only where the forecast can really use it
        long = {m: _long_mape(crop, m, h) for m in sorted(candidates)}
        long = {m: v for m, v in long.items() if v is not None}
        best = min(long, key=lambda m: long[m])
        if best != "naive" and long[best] > long["naive"] - MIN_GAIN_PCT:
            best = "naive"
        return best, long[best]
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
    # "nabc_backtest": +/- backtest MAPE only. "long_history_p10_p90": widened to
    # the 10th-90th percentile of past outcomes at this horizon (FAOSTAT/TTTA).
    range_basis: str = "nabc_backtest"


def forecast(crop: str, target: date, as_of: date | None = None) -> Forecast | None:
    """Price for `crop` on `target`, from real data up to `as_of` (default: latest).

    The range starts as +/- the chosen model's backtest MAPE (beyond 90 days that
    is the long-history MAPE at the horizon; with no long history it widens
    with sqrt(horizon/90)). From LONG_MIN_HORIZON_DAYS on, it is widened
    to at least the 10th-90th percentile of actual/forecast for that model and
    horizon over the long monthly history, so roughly 8 in 10 past outcomes fell
    inside it. None if there is no data for the crop.
    """
    series = list(history(crop))
    if not series:
        return None
    as_of = as_of or series[-1][0]
    hist = _upto(series, as_of)
    if not hist:
        return None
    start = hist[-1][0] if (as_of - hist[-1][0]).days > STALE_DAYS else as_of
    h = max(0, (target - start).days)
    name, mape = best_model(crop, h)
    model = models_for(crop).get(name, naive)
    price = model(hist, start, target, crop) if h else hist[-1][1]
    if _use_long(crop, h):
        band = mape / 100   # long-history MAPE is already measured at this horizon
    else:
        band = mape / 100 * (math.sqrt(h / 90) if h > 90 else 1.0)
    lo_ratio, hi_ratio, basis = 1 - band, 1 + band, "nabc_backtest"
    if h >= LONG_MIN_HORIZON_DAYS:
        ratios = list(long_ratios(crop, name, _bucket(h)))
        if len(ratios) >= MIN_LONG_SAMPLES:
            q_lo, q_hi = (_quantile(ratios, p) for p in RANGE_QUANTILES)
            if q_lo < lo_ratio or q_hi > hi_ratio:
                basis = "long_history_p10_p90"
            lo_ratio, hi_ratio = min(lo_ratio, q_lo), max(hi_ratio, q_hi)
    return Forecast(crop, target, round(price, 2), round(price * lo_ratio, 2),
                    round(price * hi_ratio, 2), name, mape, hist[-1][0], basis)


def _main() -> None:
    print("seasonal index (World Bank Thai 5%, 2011-2025):",
          " ".join(f"{m}:{v:.3f}" for m, v in seasonal_index().items()))
    for crop in LONG_HISTORY:
        rows = backtest(crop)
        print(f"\n{crop}: {len(daily(crop))} days of NABC data")
        for h in HORIZONS:
            line = sorted((s for s in rows if s.horizon_days == h), key=lambda s: s.mape_pct)
            print(f"  {h:>3}d  " + "   ".join(f"{s.model} {s.mape_pct:.1f}% (n={s.n})" for s in line)
                  + f"   -> chosen: {best_model(crop, h)[0]}")
        series = ", ".join(f"{s} {len(monthly(s))} months" for s in LONG_HISTORY[crop])
        print(f"  long history ({series}):")
        for h in (30, 60, 90, 120, 180, 210, 270):
            cells = []
            for m in ("naive", "drift"):
                r = list(long_ratios(crop, m, h))
                if len(r) >= MIN_LONG_SAMPLES:
                    lo, hi = (_quantile(r, p) for p in RANGE_QUANTILES)
                    cells.append(f"{m} {_long_mape(crop, m, h):.1f}% "
                                 f"80% range x{lo:.2f}-x{hi:.2f} (n={len(r)})")
            print(f"  {h:>3}d  " + "   ".join(cells) + f"   -> chosen: {best_model(crop, h)[0]}")


if __name__ == "__main__":
    _main()
