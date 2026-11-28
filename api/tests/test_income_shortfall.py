"""Harvest income calc + assets shortfall (deterministic)."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import app
from app.services import income_calc

client = TestClient(app)


def test_income_calc_farmer_price():
    r = income_calc.calculate_income("jasmine_rice", 1000, 15.0)
    assert r["income_thb"] == 15000
    assert r["price_source"] == "farmer"
    assert r["price_thb_per_kg"] == 15.0


def test_income_calc_nabc_default():
    r = income_calc.calculate_income("jasmine_rice", 2000, None)
    assert r["price_source"] == "nabc"
    assert r["price_date"]
    assert r["income_thb"] == round(2000 * r["price_thb_per_kg"])


def test_income_calc_endpoint():
    res = client.post(
        "/harvest/income-calc",
        json={"crop": "cassava", "quantity_kg": 5000, "price_thb_per_kg": 3.5},
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["income_thb"] == 17500
    assert body["price_source"] == "farmer"
    assert body["disclaimer_th"]


def test_shortfall_endpoint():
    res = client.get("/assets/demo-somchai/shortfall")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["liquid_thb"] == body["cash_on_hand_thb"] + body["savings_thb"]
    assert body["summary_th"]
    assert body["summary_en"]
    assert "LLM" in body["source_note_en"] or "not LLM" in body["source_note_en"]
    assert body["suggested_monthly_saving_thb"] >= 0


def test_shortfall_unknown_farmer():
    res = client.get("/assets/no-such-farmer/shortfall")
    assert res.status_code == 404
