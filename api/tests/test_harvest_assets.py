from datetime import date

import pytest

from app.services import assets, harvest

TODAY = date(2026, 11, 28)


@pytest.fixture(autouse=True)
def _seed_prices_by_default(monkeypatch):
    """Formula tests use fixed seed prices; real-price tests opt back in."""
    monkeypatch.setenv("USE_REAL_PRICES", "false")
FID = "demo-somchai"

PLOTS = [
    # Late planting: flowering waits for 45 days of growth (Nov 30), harvest Dec 30.
    {"id": "plot-rice", "farmer_id": FID, "crop": "jasmine_rice", "area_rai": 15,
     "planted_on": "2026-10-16", "condition": "good"},
    {"id": "plot-cassava", "farmer_id": FID, "crop": "cassava", "area_rai": 8,
     "planted_on": "2026-05-01", "condition": "average"},
    {"id": "plot-other", "farmer_id": "someone-else", "crop": "sugarcane", "area_rai": 5,
     "planted_on": "2026-01-01", "condition": "poor"},
]

PRICES = [
    {"crop": "jasmine_rice", "date": "2026-12-25", "price_thb_per_kg": 14.8},
    {"crop": "jasmine_rice", "date": "2026-12-30", "price_thb_per_kg": 15.2},
    {"crop": "jasmine_rice", "date": "2027-01-10", "price_thb_per_kg": 16.0},
    {"crop": "cassava", "date": "2027-02-20", "price_thb_per_kg": 2.6},
    {"crop": "cassava", "date": "2027-03-10", "price_thb_per_kg": 2.9},
]


# ---------- harvest ----------

def test_harvest_dates_per_crop():
    assert harvest.harvest_date("jasmine_rice", "2026-10-16") == date(2026, 12, 30)
    assert harvest.harvest_date("cassava", "2026-05-01") == date(2027, 2, 25)
    assert harvest.harvest_date("sugarcane", "2026-01-01") == date(2026, 12, 1)
    assert harvest.harvest_date("maize", "2026-06-01") == date(2026, 9, 29)
    assert harvest.harvest_date("pineapple", "2026-01-01") == date(2027, 6, 25)


def test_sugarcane_harvest_waits_for_the_crushing_season():
    # Planted May: 300 days lands in late February, inside the season.
    assert harvest.harvest_date("sugarcane", "2026-05-01") == date(2027, 2, 25)
    # Planted October: mature in July, mills open in December (14 months).
    assert harvest.harvest_date("sugarcane", "2026-10-01") == date(2027, 12, 1)


def test_cane_season_matches_faostat_price_months():
    """FAOSTAT only has Thai cane prices in months the mills buy."""
    import csv
    from pathlib import Path

    path = Path(harvest.__file__).resolve().parents[1] / "datasets" / "faostat_thai_monthly_prices.csv"
    months = [int(r["month"][5:]) for r in csv.DictReader(path.open(encoding="utf-8"))
              if r["series"] == "faostat_sugarcane"]
    assert len(months) > 60
    assert not set(months) & {7, 8, 9, 10}
    inside = sum(m in harvest.CANE_SEASON_MONTHS for m in months)
    assert inside / len(months) > 0.75          # 68 of 86 (Nov and May are the edges)


def test_perennials_sell_every_month_once_mature():
    # Mature rubber: next month's sales, one month of the yearly yield.
    assert harvest.harvest_date("rubber", "2015-06-01", TODAY) == date(2026, 12, 28)
    assert harvest.expected_yield_kg("rubber", 12, "average") == pytest.approx(220)
    assert harvest.expected_yield_kg("oil_palm", 10, "good") == pytest.approx(2658.33, abs=0.01)
    # Young trees: first harvest when they mature.
    assert harvest.harvest_date("rubber", "2024-01-01", TODAY) == date(2031, 1, 1)
    assert harvest.harvest_date("oil_palm", "2024-02-29", TODAY) == date(2027, 2, 28)


def test_jasmine_rice_harvest_follows_day_length_not_planting_date():
    """Hom Mali flowers ~20 Oct whatever the planting date, then 30 days to harvest."""
    for planted in ("2026-06-01", "2026-07-15", "2026-09-01"):
        assert harvest.harvest_date("jasmine_rice", planted) == date(2026, 11, 19)
    # Planted too late to have 45 days of growth by 20 Oct: flowering waits.
    assert harvest.harvest_date("jasmine_rice", "2026-09-17") == date(2026, 12, 1)


def test_unknown_crop_raises():
    with pytest.raises(ValueError):
        harvest.harvest_date("durian", "2026-01-01")


def test_yield_with_condition_factors():
    assert harvest.expected_yield_kg("jasmine_rice", 15, "good") == pytest.approx(6600)
    assert harvest.expected_yield_kg("cassava", 8, "average") == pytest.approx(26400)
    assert harvest.expected_yield_kg("jasmine_rice", 10, "poor") == pytest.approx(3200)


def test_yield_baselines_match_faostat():
    """Baselines stay in line with FAOSTAT national yields (2020-2024 mean)."""
    import csv
    from pathlib import Path

    path = Path(harvest.__file__).resolve().parents[1] / "datasets" / "faostat_thai_yields.csv"
    rows = list(csv.DictReader(path.open(encoding="utf-8")))
    mean = {}
    crops = ("jasmine_rice", "cassava", "sugarcane", "maize", "pineapple", "rubber", "oil_palm")
    for crop in crops:
        vals = [float(r["yield_kg_per_rai"]) for r in rows
                if r["crop"] == crop and 2020 <= int(r["year"]) <= 2024]
        assert len(vals) == 5
        mean[crop] = sum(vals) / 5
    for crop in crops[1:]:
        assert harvest.BASELINE_KG_PER_RAI[crop] == pytest.approx(mean[crop], rel=0.03)
    # National rice includes irrigated dry-season crops; rain-fed Hom Mali is lower.
    assert harvest.BASELINE_KG_PER_RAI["jasmine_rice"] < mean["jasmine_rice"]


def test_nearest_price_and_fallback():
    assert harvest.nearest_price("jasmine_rice", date(2026, 12, 30), PRICES) == 15.2
    assert harvest.nearest_price("jasmine_rice", date(2027, 1, 4), PRICES) == 15.2  # 5d vs 6d
    assert harvest.nearest_price("sugarcane", date(2027, 1, 1), PRICES) == 1.1


def test_predict_full_rice_card():
    preds = harvest.predict(FID, plots=PLOTS, market_prices=PRICES, today=TODAY)
    assert [p["plot_id"] for p in preds] == ["plot-rice", "plot-cassava"]  # filtered + sorted
    rice = preds[0]
    assert rice["expected_harvest_date"] == "2026-12-30"
    assert rice["yield_kg"] == {"low": 5610, "expected": 6600, "high": 7590}
    assert rice["forecast_price_thb_per_kg"] == 15.2
    assert rice["income_thb"] == {"low": 85272, "expected": 100320, "high": 115368}
    assert "อีก 32 วัน" in rice["explanation_th"]
    assert "ข้าวหอมมะลิ" in rice["explanation_th"]


def test_predict_cassava_uses_nearest_forecast():
    cassava = harvest.predict(FID, plots=PLOTS, market_prices=PRICES, today=TODAY)[1]
    assert cassava["expected_harvest_date"] == "2027-02-25"
    assert cassava["forecast_price_thb_per_kg"] == 2.6
    assert cassava["income_thb"]["expected"] == 68640   # 26,400 kg x 2.6


def test_rubber_month_index_from_doa_output():
    idx = harvest.rubber_month_index()
    assert set(idx) == set(range(1, 13))
    assert sum(idx.values()) / 12 == pytest.approx(1.0, abs=0.001)
    # Cool dry season high, leaf fall / early rains low (DOA 2020, 2022, 2026).
    assert idx[1] > 1.1 and idx[2] > 1.05
    assert idx[4] < 0.9 and idx[6] < 0.9
    assert harvest.expected_yield_kg("rubber", 12, "average", 1) == pytest.approx(220 * idx[1])


def test_rubber_dataset_months_add_up_to_the_books_totals():
    import csv
    rows = list(csv.DictReader(harvest.RUBBER_PRODUCTION_PATH.open(encoding="utf-8")))
    m2022 = sum(float(r["production_t"]) for r in rows if r["year"] == "2022" and r["month"])
    a2022 = next(float(r["production_t"]) for r in rows if r["year"] == "2022" and not r["month"])
    assert m2022 == a2022 == 5142492


def test_rubber_index_is_flat_without_dataset(monkeypatch, tmp_path):
    monkeypatch.setattr(harvest, "RUBBER_PRODUCTION_PATH", tmp_path / "missing.csv")
    harvest.rubber_month_index.cache_clear()
    try:
        assert set(harvest.rubber_month_index().values()) == {1.0}
    finally:
        harvest.rubber_month_index.cache_clear()


def test_predict_new_crops_with_fallback_prices():
    plots = [
        {"id": "p-maize", "farmer_id": FID, "crop": "maize", "area_rai": 10,
         "planted_on": "2026-08-01", "condition": "average"},
        {"id": "p-rubber", "farmer_id": FID, "crop": "rubber", "area_rai": 12,
         "planted_on": "2012-05-01", "condition": "average"},
        {"id": "p-palm", "farmer_id": FID, "crop": "oil_palm", "area_rai": 6,
         "planted_on": "2019-03-01", "condition": "poor"},
        {"id": "p-pine", "farmer_id": FID, "crop": "pineapple", "area_rai": 3,
         "planted_on": "2026-01-10", "condition": "good"},
    ]
    preds = {p["crop"]: p for p in harvest.predict(FID, plots=plots, market_prices=PRICES,
                                                    today=TODAY)}
    assert set(preds) == {"maize", "rubber", "oil_palm", "pineapple"}
    maize = preds["maize"]
    assert maize["expected_harvest_date"] == "2026-11-29"
    assert maize["yield_kg"]["expected"] == 7400
    assert maize["income_thb"]["expected"] == 71040            # 7,400 kg x 9.6
    rubber = preds["rubber"]
    assert rubber["expected_harvest_date"] == "2026-12-28"
    assert rubber["yield_kg"]["expected"] == 227                # 12 x 220 / 12 x Dec 1.03
    assert rubber["income_thb"]["expected"] == 16768            # 226.6 kg x 74.0
    assert "one month of output" in rubber["explanation_en"]
    assert "ยางพารา" in rubber["explanation_th"]
    assert preds["oil_palm"]["yield_kg"]["expected"] == 1160    # 6 x 2,900 / 12 x 0.8
    assert preds["pineapple"]["expected_harvest_date"] == "2027-07-04"
    assert preds["pineapple"]["forecast_price_thb_per_kg"] == 12.1


def test_round_half_up():
    assert harvest.round_half_up(2.5) == 3
    assert harvest.round_half_up(3.5) == 4
    assert harvest.round_half_up(-2.5) == -3


# ---------- assets ----------

FARMER = {"id": FID, "cash_on_hand_thb": 12000, "savings_thb": 30000, "debt_thb": 80000}

ASSETS = [
    {"id": "a-land", "farmer_id": FID, "type": "land", "name": "ที่นา", "quantity": 23,
     "unit_value_thb": 150000},
    {"id": "a-tractor", "farmer_id": FID, "type": "equipment", "name": "รถไถเดินตาม",
     "quantity": 1, "unit_value_thb": 50000, "purchase_year": 2022, "useful_life_years": 10},
    {"id": "a-pump", "farmer_id": FID, "type": "equipment", "name": "ปั๊มน้ำ",
     "quantity": 1, "unit_value_thb": 8000, "purchase_year": 2010, "useful_life_years": 8},
    {"id": "a-cows", "farmer_id": FID, "type": "livestock", "name": "วัว", "quantity": 3,
     "unit_value_thb": 25000},
    {"id": "a-crop", "farmer_id": FID, "type": "crop", "name": "ข้าวในนา", "quantity": 1,
     "unit_value_thb": 999999},
]


def test_straight_line_depreciation_and_salvage_floor():
    v, dep = assets.equipment_value(50000, 1, 2022, 10, TODAY)
    assert (v, dep) == (pytest.approx(30000), 40)
    v, dep = assets.equipment_value(8000, 1, 2010, 8, TODAY)  # fully depreciated
    assert (v, dep) == (pytest.approx(800), 90)


def test_overview_totals_and_net_worth():
    preds = harvest.predict(FID, plots=PLOTS, market_prices=PRICES, today=TODAY)
    ov = assets.overview(FID, farmer=FARMER, assets=ASSETS, harvest=preds, today=TODAY)

    by_type = {b["type"]: b["value_thb"] for b in ov["by_type"]}
    assert by_type == {
        "land": 3_450_000,
        "equipment": 30_800,
        "livestock": 62_216,             # 3 cows x 250 kg x 82.954 THB/kg (FAOSTAT 2024)
        "crop": 85_272 + 58_344,         # low end of each income range
    }
    assert [b["type"] for b in ov["by_type"]] == ["land", "equipment", "livestock", "crop"]
    assert ov["total_value_thb"] == sum(by_type.values())
    assert ov["net_worth_thb"] == ov["total_value_thb"] + 12000 + 30000 - 80000
    # crop row from assets table ignored (plots exist), replaced by per-plot items
    ids = [i["id"] for i in ov["items"]]
    assert "a-crop" not in ids and "crop-plot-rice" in ids
    assert all(isinstance(i["value_thb"], int) for i in ov["items"])


def test_livestock_uses_faostat_live_weight_price_where_it_applies():
    year, cattle = assets.livestock_prices()["cattle"]
    assert year >= 2024 and 40 < cattle < 200            # THB per kg live weight
    rows = [
        {"id": "cow", "type": "livestock", "name": "วัว", "quantity": 2, "unit_value_thb": 1},
        {"id": "buf", "type": "livestock", "name_en": "Buffalo", "name": "x", "quantity": 1,
         "unit_value_thb": 1, "live_weight_kg": 500},
        {"id": "hen", "type": "livestock", "name": "ไก่บ้าน", "quantity": 20, "unit_value_thb": 400},
    ]
    ov = assets.overview(FID, farmer={}, assets=rows, harvest=[], today=TODAY)
    items = {i["id"]: i for i in ov["items"]}
    assert items["cow"]["value_thb"] == harvest.round_half_up(2 * 250 * cattle)
    assert "FAOSTAT" in items["cow"]["note_en"]
    buffalo = assets.livestock_prices()["buffalo"][1]
    assert items["buf"]["value_thb"] == harvest.round_half_up(500 * buffalo)     # row's own weight wins
    assert items["hen"]["value_thb"] == 8000                     # farmer's value kept


def test_livestock_falls_back_to_unit_value_without_dataset(monkeypatch):
    monkeypatch.setattr(assets, "livestock_prices", lambda: {})
    row = {"id": "cow", "type": "livestock", "name": "วัว", "quantity": 2, "unit_value_thb": 20000}
    ov = assets.overview(FID, farmer={}, assets=[row], harvest=[], today=TODAY)
    assert ov["items"][0]["value_thb"] == 40000


def test_crop_value_falls_back_to_80pct_without_a_range():
    pred = {"plot_id": "p", "crop": "cassava", "area_rai": 1,
            "income_thb": {"low": 1000, "expected": 1000, "high": 1000}}
    assert assets._crop_items([pred])[0]["value_thb"] == 800


def test_overview_uses_crop_rows_when_no_plots():
    ov = assets.overview(FID, farmer=FARMER, assets=ASSETS, harvest=[], today=TODAY)
    crop = next(b for b in ov["by_type"] if b["type"] == "crop")
    assert crop["value_thb"] == 999999


# ---------- demo date ----------

def test_demo_today_from_price_history(monkeypatch):
    monkeypatch.delenv("DEMO_TODAY", raising=False)
    prices = [{"crop": "x", "date": "2025-08-31", "price_thb_per_kg": 1}]
    assert harvest.demo_today(prices) == date(2025, 11, 28)  # 90th day of history
    monkeypatch.setenv("DEMO_TODAY", "2026-01-01")
    assert harvest.demo_today(prices) == date(2026, 1, 1)


# ---------- endpoints against T1 app + seed.json ----------

@pytest.fixture
def client(monkeypatch):
    from fastapi.testclient import TestClient

    from app.main import app

    monkeypatch.setenv("USE_SEED_JSON", "true")
    monkeypatch.delenv("DEMO_TODAY", raising=False)
    return TestClient(app)


def test_harvest_endpoint_uses_seed(client):
    body = client.get(f"/harvest/{FID}").json()
    assert [p["plot_id"] for p in body] == ["plot-rice-1", "plot-cassava-1"]
    rice = body[0]
    # planted 2025-09-17: flowering 2025-11-01 (45 days' growth), harvest + 30 days
    assert rice["expected_harvest_date"] == "2025-12-01"
    assert rice["yield_kg"]["expected"] == 6600           # 15 rai * 400 * 1.1
    assert "อีก 3 วัน" in rice["explanation_th"]           # demo today = 2025-11-28
    assert "in 3 days" in rice["explanation_en"]


def test_assets_endpoint_uses_seed(client):
    body = client.get(f"/assets/{FID}").json()
    by_type = {b["type"]: b["value_thb"] for b in body["by_type"]}
    assert by_type["land"] == 920_000
    assert by_type["livestock"] == 49_477   # 2 cows x 250 kg x 82.954 + 20 chickens x 400
    assert "asset-crop-1" not in [i["id"] for i in body["items"]]  # replaced by plots
    for item in body["items"]:  # every seed item has English for the EN toggle
        assert item["name_en"] and item["note_en"], item["id"]
    assert body["net_worth_thb"] == body["total_value_thb"] + 8200 + 15000 - 45000


def test_unknown_farmer_404(client):
    assert client.get("/harvest/nobody").status_code == 404
    assert client.get("/assets/nobody").status_code == 404


# ---------- robustness: one bad row must not break the endpoint ----------

def test_bad_plots_are_skipped_not_fatal():
    good = {"id": "ok", "farmer_id": FID, "crop": "jasmine_rice", "area_rai": "15",
            "planted_on": "2026-09-01", "condition": None}
    bad = [
        {"id": "no-date", "farmer_id": FID, "crop": "jasmine_rice", "area_rai": 10},
        {"id": "null-date", "farmer_id": FID, "crop": "jasmine_rice", "area_rai": 10, "planted_on": None},
        {"id": "durian", "farmer_id": FID, "crop": "durian", "area_rai": 3, "planted_on": "2026-01-01"},
        {"id": "null-area", "farmer_id": FID, "crop": "cassava", "area_rai": None, "planted_on": "2026-05-01"},
    ]
    preds = harvest.predict(FID, plots=bad + [good], market_prices=PRICES, today=TODAY)
    assert [p["plot_id"] for p in preds] == ["ok"]
    assert preds[0]["yield_kg"]["expected"] == 6000  # string area, null condition -> factor 1.0


def test_assets_tolerate_strings_nulls_and_unknown_types():
    rows = [
        {"id": "eq", "farmer_id": FID, "type": "equipment", "name": "x", "quantity": "1",
         "unit_value_thb": "50000", "purchase_year": "2022", "useful_life_years": "10"},
        {"id": "car", "farmer_id": FID, "type": "vehicle", "name": "pickup", "quantity": 1,
         "unit_value_thb": 100000},
        {"id": "blank", "farmer_id": FID, "type": "equipment", "name": "y", "quantity": None,
         "unit_value_thb": None, "purchase_year": None, "useful_life_years": None},
    ]
    ov = assets.overview(FID, farmer={"cash_on_hand_thb": "100", "savings_thb": None,
                                      "debt_thb": 0}, assets=rows, harvest=[], today=TODAY)
    values = {i["id"]: i["value_thb"] for i in ov["items"]}
    assert values == {"eq": 30000, "car": 100000, "blank": 0}
    # every listed item is counted: by_type, total and net worth agree with the list
    assert ov["total_value_thb"] == sum(values.values()) == sum(b["value_thb"] for b in ov["by_type"])
    assert ov["net_worth_thb"] == ov["total_value_thb"] + 100


# ---------- real-price switch (USE_REAL_PRICES) ----------

def test_real_prices_on_by_default(monkeypatch):
    monkeypatch.delenv("USE_REAL_PRICES", raising=False)
    assert harvest.use_real_prices()


def test_real_prices_switch_off_keeps_seed():
    rice = harvest.predict(FID, plots=PLOTS, market_prices=PRICES, today=TODAY)[0]
    assert rice["forecast_price_thb_per_kg"] == 15.2      # seed price, unchanged


def test_real_prices_on_uses_model_and_widens_income_range(monkeypatch):
    from app.services import price_model

    monkeypatch.setenv("USE_REAL_PRICES", "true")
    fake = price_model.Forecast("jasmine_rice", date(2026, 12, 30), 16.0, 15.0, 17.0,
                                "naive", 6.25, TODAY)
    monkeypatch.setattr(price_model, "forecast", lambda crop, target, as_of=None: fake)
    rice = harvest.predict(FID, plots=PLOTS, market_prices=PRICES, today=TODAY)[0]
    assert rice["forecast_price_thb_per_kg"] == 16.0
    assert rice["income_thb"] == {"low": 5610 * 15, "expected": 6600 * 16, "high": 7590 * 17}


def test_stale_real_price_is_flagged_on_the_card(monkeypatch):
    from app.services import price_model

    monkeypatch.setenv("USE_REAL_PRICES", "true")
    plots = [{"id": "p-pine", "farmer_id": FID, "crop": "pineapple", "area_rai": 3,
              "planted_on": "2026-01-10", "condition": "good"}]
    pine = harvest.predict(FID, plots=plots, market_prices=PRICES, today=TODAY)[0]
    last = price_model.history("pineapple")[-1][0]            # FAOSTAT, Jan 2025
    assert f"latest price data: {last:%b %Y}" in pine["explanation_en"]
    assert "ข้อมูลราคาล่าสุด" in pine["explanation_th"]
    # A fresh NABC price carries no such note.
    rice = harvest.predict(FID, plots=PLOTS, market_prices=PRICES, today=TODAY)[0]
    assert "latest price data" not in rice["explanation_en"]


def test_real_prices_failure_falls_back_to_seed(monkeypatch):
    from app.services import price_model

    monkeypatch.setenv("USE_REAL_PRICES", "true")
    def boom(*a, **k):
        raise OSError("dataset missing")
    monkeypatch.setattr(price_model, "forecast", boom)
    rice = harvest.predict(FID, plots=PLOTS, market_prices=PRICES, today=TODAY)[0]
    assert rice["forecast_price_thb_per_kg"] == 15.2
