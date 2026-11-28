from datetime import date

import pytest

from app.services import assets, harvest

TODAY = date(2026, 11, 28)
FID = "demo-somchai"

PLOTS = [
    {"id": "plot-rice", "farmer_id": FID, "crop": "jasmine_rice", "area_rai": 15,
     "planted_on": "2026-09-01", "condition": "good"},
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
    assert harvest.harvest_date("jasmine_rice", "2026-09-01") == date(2026, 12, 30)
    assert harvest.harvest_date("cassava", "2026-05-01") == date(2027, 2, 25)
    assert harvest.harvest_date("sugarcane", "2026-01-01") == date(2027, 1, 1)


def test_unknown_crop_raises():
    with pytest.raises(ValueError):
        harvest.harvest_date("durian", "2026-01-01")


def test_yield_with_condition_factors():
    assert harvest.expected_yield_kg("jasmine_rice", 15, "good") == pytest.approx(6600)
    assert harvest.expected_yield_kg("cassava", 8, "average") == pytest.approx(28000)
    assert harvest.expected_yield_kg("jasmine_rice", 10, "poor") == pytest.approx(3200)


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
    assert cassava["income_thb"]["expected"] == 72800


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
        "livestock": 75_000,
        "crop": round(100320 * 0.8) + round(72800 * 0.8),  # 80,256 + 58,240
    }
    assert [b["type"] for b in ov["by_type"]] == ["land", "equipment", "livestock", "crop"]
    assert ov["total_value_thb"] == sum(by_type.values())
    assert ov["net_worth_thb"] == ov["total_value_thb"] + 12000 + 30000 - 80000
    # crop row from assets table ignored (plots exist), replaced by per-plot items
    ids = [i["id"] for i in ov["items"]]
    assert "a-crop" not in ids and "crop-plot-rice" in ids
    assert all(isinstance(i["value_thb"], int) for i in ov["items"])


def test_overview_uses_crop_rows_when_no_plots():
    ov = assets.overview(FID, farmer=FARMER, assets=ASSETS, harvest=[], today=TODAY)
    crop = next(b for b in ov["by_type"] if b["type"] == "crop")
    assert crop["value_thb"] == 999999


# ---------- routers ----------

def test_routers_return_contract_shapes(monkeypatch):
    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    from app.routers import assets as assets_router
    from app.routers import harvest as harvest_router

    real_predict = harvest.predict
    monkeypatch.setattr(harvest, "predict", lambda fid, **kw: real_predict(
        fid, plots=PLOTS, market_prices=PRICES, today=TODAY))
    real_overview = assets.overview
    monkeypatch.setattr(assets, "overview", lambda fid, **kw: real_overview(
        fid, farmer=FARMER, assets=ASSETS, today=TODAY))

    api = FastAPI()
    api.include_router(harvest_router.router)
    api.include_router(assets_router.router)
    c = TestClient(api)

    h = c.get(f"/harvest/{FID}").json()
    assert set(h[0]) == {"plot_id", "crop", "area_rai", "expected_harvest_date", "yield_kg",
                         "forecast_price_thb_per_kg", "income_thb", "explanation_th"}
    a = c.get(f"/assets/{FID}").json()
    assert set(a) == {"total_value_thb", "by_type", "items", "net_worth_thb"}
