import json
from datetime import date, timedelta

import pytest

from app.services import nabc, price_model


# ---------- NABC parser ----------

def _encode(value):
    """Tiny devalue encoder: every value is stored once and referenced by index,
    like Nuxt's __NUXT_DATA__ (including a ShallowReactive wrapper)."""
    payload = []

    def put(v):
        payload.append(None)
        i = len(payload) - 1
        if isinstance(v, dict):
            payload[i] = {k: put(x) for k, x in v.items()}
        elif isinstance(v, list):
            payload[i] = [put(x) for x in v]
        else:
            payload[i] = v
        return i

    payload.append(["ShallowReactive", 1])
    put(value)
    return payload


def _page(products):
    data = {"page": {"farm-prices-detail": {"products": products}}}
    return ('<html><script id="__NUXT_DATA__" type="application/json">'
            f"{json.dumps(_encode(data))}</script></html>")


def test_parse_dashboard_converts_units_and_skips_bad_points():
    html = _page([
        {"key": "rice_hommali", "unit_en": "THB/tonne", "series": [
            {"d": "2026-11-25", "med": 15500, "lo": 13000, "hi": 16500, "n": 6},
            {"d": "bad-date", "med": 1},
            {"d": "2026-11-26", "med": 0},
        ]},
        {"key": "cassava25", "unit_en": "THB/kg", "series": [
            {"d": "2026-11-26", "med": 3.85, "lo": 3.65, "hi": 4.05, "n": 3},
        ]},
        {"key": "egg", "unit_en": "THB/100 eggs", "series": [{"d": "2026-11-26", "med": 370}]},
    ])
    pts = nabc.parse_dashboard(html)
    rice = [p for p in pts if p.crop == "jasmine_rice"]
    assert len(rice) == 1 and rice[0].price_thb_per_kg == 15.5   # tonne -> kg
    assert [p.price_thb_per_kg for p in pts if p.crop == "cassava"] == [3.85]
    assert any(p.product == "egg" and p.price_thb_per_kg is None for p in pts)


def test_parse_dashboard_rejects_unit_change_and_missing_data():
    with pytest.raises(nabc.NabcFormatError):
        nabc.parse_dashboard(_page([{"key": "rice_hommali", "unit_en": "THB/kg",
                                     "series": [{"d": "2026-11-26", "med": 15.5}]}]))
    with pytest.raises(nabc.NabcFormatError):
        nabc.parse_dashboard("<html>no data</html>")


# ---------- models / backtest ----------

def _series(start: date, values):
    return [(start + timedelta(days=i), v) for i, v in enumerate(values)]


def test_backtest_has_no_lookahead():
    # Flat history, then a jump on the last day only: no origin may see the jump.
    s = _series(date(2026, 1, 1), [10.0] * 120 + [20.0])
    scores = price_model.backtest("cassava", s, horizons=(30,))
    naive = next(x for x in scores if x.model == "naive")
    assert naive.mape_pct < 50  # the jump is only scored as an actual, never used as input


def test_drift_follows_trend_and_naive_does_not():
    s = _series(date(2026, 1, 1), [2.0 + 0.01 * i for i in range(200)])
    origin, target = s[-1][0], s[-1][0] + timedelta(days=30)
    assert price_model.naive(s, origin, target, "cassava") == pytest.approx(3.99)
    assert price_model.drift(s, origin, target, "cassava") > 3.99


def test_drift_needs_history_and_is_capped():
    short = _series(date(2026, 1, 1), [2.30, 2.10, 2.20, 2.25])     # 4 days of noise
    o = short[-1][0]
    assert price_model.drift(short, o, o + timedelta(days=200), "cassava") == 2.25
    steep = _series(date(2026, 1, 1), [1.0 + 0.05 * i for i in range(90)])
    o = steep[-1][0]
    assert price_model.drift(steep, o, o + timedelta(days=365), "cassava") == pytest.approx(
        steep[-1][1] * 1.25)


def test_best_model_requires_real_gain(monkeypatch):
    fake = [price_model.Score("cassava", "naive", 30, 5.0, 10),
            price_model.Score("cassava", "drift", 30, 4.8, 10)]
    monkeypatch.setattr(price_model, "backtest", lambda crop: fake)
    price_model.best_model.cache_clear()
    assert price_model.best_model("cassava", 30)[0] == "naive"   # 0.2 pt gain is noise
    fake[1] = price_model.Score("cassava", "drift", 30, 3.0, 10)
    price_model.best_model.cache_clear()
    assert price_model.best_model("cassava", 30) == ("drift", 3.0)
    price_model.best_model.cache_clear()


def test_seasonal_is_never_auto_selected(monkeypatch):
    fake = [price_model.Score("jasmine_rice", "naive", 90, 6.5, 10),
            price_model.Score("jasmine_rice", "seasonal_k2", 90, 1.0, 10)]
    monkeypatch.setattr(price_model, "backtest", lambda crop: fake)
    price_model.best_model.cache_clear()
    assert price_model.best_model("jasmine_rice", 90)[0] == "naive"
    price_model.best_model.cache_clear()


# ---------- real data shipped in app/datasets ----------

def test_real_datasets_load_and_forecast_has_a_range():
    assert len(price_model.daily("jasmine_rice")) > 200
    assert len(price_model.daily("cassava")) > 200
    assert len(price_model.worldbank_monthly()) > 700
    idx = price_model.seasonal_index()
    assert set(idx) == set(range(1, 13)) and abs(sum(idx.values()) / 12 - 1) < 1e-9

    last = price_model.daily("jasmine_rice")[-1][0]
    f = price_model.forecast("jasmine_rice", last + timedelta(days=60))
    assert f is not None and f.low < f.price_thb_per_kg < f.high
    assert 8 < f.price_thb_per_kg < 30            # sane THB/kg for Hom Mali paddy
    assert price_model.forecast("durian", last) is None


# ---------- long history (FAOSTAT + TTTA) ----------

def test_long_datasets_load():
    assert len(price_model.monthly("faostat_paddy")) > 120
    assert len(price_model.monthly("faostat_cassava")) > 120
    ttta = price_model.monthly("ttta_cassava")
    assert len(ttta) >= 46 and all(1.0 < p < 6.0 for _, p in ttta)   # THB/kg, 25% starch
    assert price_model.monthly("nope") == ()


def test_ttta_matches_nabc_where_they_overlap():
    """The splice is only valid while TTTA and NABC agree on the level."""
    from collections import defaultdict
    nabc = defaultdict(list)
    for d, p in price_model.daily("cassava"):
        nabc[(d.year, d.month)].append(p)
    pairs = [(sum(nabc[(d.year, d.month)]) / len(nabc[(d.year, d.month)]), p)
             for d, p in price_model.monthly("ttta_cassava") if (d.year, d.month) in nabc]
    assert len(pairs) >= 10
    assert sum(abs(n / t - 1) for n, t in pairs) / len(pairs) < 0.05


def test_history_splices_ttta_before_nabc_only():
    hist = price_model.history("cassava")
    first_nabc = price_model.daily("cassava")[0][0]
    before = [p for p in hist if p[0] < first_nabc]
    assert before and all(d.day == 15 for d, _ in before)       # TTTA monthly points
    assert hist[len(before):] == price_model.daily("cassava")    # NABC untouched
    assert price_model.history("jasmine_rice") == price_model.daily("jasmine_rice")


def test_long_ratios_have_no_lookahead(monkeypatch):
    # Flat series with one late jump: only forecasts whose target is the jump miss.
    pts = tuple((date(2010 + i // 12, i % 12 + 1, 15), 10.0) for i in range(60)) + (
        (date(2015, 1, 15), 20.0),)
    monkeypatch.setattr(price_model, "monthly", lambda s: pts)
    monkeypatch.setitem(price_model.LONG_HISTORY, "cassava", ("x",))
    price_model.long_ratios.cache_clear()
    r = price_model.long_ratios("cassava", "naive", 30)
    price_model.long_ratios.cache_clear()
    assert sorted(set(r)) == [1.0, 2.0] and r.count(2.0) == 1


def test_beyond_90_days_uses_long_history_and_honest_range():
    as_of = date(2025, 11, 28)
    f = price_model.forecast("cassava", date(2026, 6, 20), as_of=as_of)   # ~7 months
    assert f.model == "naive"                 # drift loses to naive at 7 months on 15 years
    assert f.range_basis == "long_history_p10_p90"
    assert f.low / f.price_thb_per_kg < 0.8 and f.high / f.price_thb_per_kg > 1.2
    rice = price_model.forecast("jasmine_rice", date(2026, 1, 15), as_of=as_of)
    # The old +/-5.5% range (14.65-16.35) missed the real ~16.4 in Jan 2026.
    assert rice.low < 15.5 < 16.4 < rice.high


# ---------- newer crops ----------

def test_new_crops_have_real_data_and_sane_forecasts():
    for crop in ("maize", "oil_palm", "rubber"):
        assert len(price_model.daily(crop)) > 200                 # NABC daily
    for series in ("faostat_maize", "faostat_rubber", "faostat_pineapple",
                   "faostat_sugarcane", "faostat_oil_palm"):
        assert len(price_model.monthly(series)) > 60
    as_of = date(2025, 11, 28)
    sane = {"maize": (5, 20), "oil_palm": (3, 15), "rubber": (30, 150),
            "pineapple": (4, 30), "sugarcane": (0.5, 3)}
    for crop, (lo, hi) in sane.items():
        f = price_model.forecast(crop, date(2026, 3, 1), as_of=as_of)
        assert f is not None and lo < f.price_thb_per_kg < hi, crop
        assert f.low < f.price_thb_per_kg < f.high, crop


def test_crops_without_nabc_forecast_from_faostat_months():
    """Pineapple has no NABC series: history is FAOSTAT, horizon counts from its
    last month (Jan 2025), and the model/range come from the long history."""
    hist = price_model.history("pineapple")
    assert hist == price_model.monthly("faostat_pineapple")
    last = hist[-1][0]
    f = price_model.forecast("pineapple", date(2025, 12, 15), as_of=date(2025, 11, 28))
    assert f.as_of == last
    model, mape = price_model.best_model("pineapple", (date(2025, 12, 15) - last).days)
    assert (f.model, f.backtest_mape_pct) == (model, mape) and mape > 15
    assert f.range_basis == "long_history_p10_p90"


def test_revert_pulls_toward_three_year_mean_only_with_enough_history():
    flat = [(date(2020, 1, 15) + timedelta(days=30 * i), 10.0) for i in range(40)]
    spike = flat + [(flat[-1][0] + timedelta(days=30), 20.0)]
    o = spike[-1][0]
    far = price_model.revert(spike, o, o + timedelta(days=3650), "x")
    assert 10.0 < far < 10.5                          # ~ back to the 3-year mean
    near = price_model.revert(spike, o, o + timedelta(days=30), "x")
    assert 18.5 < near < 20.0                         # barely moves next month
    short = spike[-12:]                               # one year: no long-run level
    assert price_model.revert(short, o, o + timedelta(days=3650), "x") == 20.0


def test_revert_is_chosen_only_where_it_wins_and_can_be_used():
    assert price_model.best_model("pineapple", 720)[0] == "revert"
    assert price_model.best_model("rubber", 720)[0] != "revert"     # NABC history: 1 year
    assert price_model.best_model("cassava", 210)[0] == "naive"     # demo horizon unchanged
