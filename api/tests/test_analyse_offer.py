"""Deterministic offer analyser + market-prices endpoint."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import app
from app.services.fairprice import AnalyseOfferInput, analyse_offer

client = TestClient(app)


def test_analyse_offer_hand_calc():
    # 1000 kg @ 15 THB/kg, 2% commission, 1% quality, 500 fixed, 200 transport, 0 days
    r = analyse_offer(
        AnalyseOfferInput(
            crop="jasmine_rice",
            quantity_kg=1000,
            offer_thb_per_kg=15,
            transport_thb=200,
            commission_pct=2,
            quality_deduction_pct=1,
            fixed_fees_thb=500,
            days_to_payment=0,
        ),
        reference_thb_per_kg=15.5,
        reference_date="2026-11-26",
        reference_source="NABC farm-prices dashboard",
    )
    assert r.gross_thb == 15000
    assert r.quality_deduction_thb == 150  # 1% of 15000
    assert r.commission_thb == 297  # 2% of (15000-150)
    assert r.transport_thb == 200
    assert r.fixed_fees_thb == 500
    assert r.payment_delay_cost_thb == 0
    assert r.net_thb == 15000 - 150 - 297 - 500 - 200
    assert r.net_thb_per_kg == round(r.net_thb / 1000, 2)
    assert r.vs_reference_thb_per_kg == round(15 - 15.5, 2)
    assert r.vs_reference_net_thb_per_kg == round(r.net_thb_per_kg - 15.5, 2)


def test_analyse_offer_endpoint_with_nabc_reference():
    res = client.post(
        "/fairprice/analyse-offer",
        json={
            "crop": "jasmine_rice",
            "quantity_kg": 6000,
            "offer_thb_per_kg": 14.2,
            "distance_km": 12,
            "commission_pct": 2,
            "quality_deduction_pct": 1,
            "fixed_fees_thb": 500,
            "days_to_payment": 3,
        },
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["gross_thb"] > body["net_thb"]
    assert body["net_thb_per_kg"] > 0
    assert body["reference_thb_per_kg"] is not None
    assert body["reference_date"]
    assert "NABC" in (body["reference_source"] or "")
    assert body["disclaimer_th"]
    assert body["explanation_th"]


def test_market_prices_endpoint_returns_real_nabc_rows():
    res = client.get("/fairprice/market-prices", params={"crop": "jasmine_rice", "limit": 3})
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["quotes"]
    q = body["quotes"][0]
    assert q["crop"] == "jasmine_rice"
    assert q["price_thb_per_kg"] and q["price_thb_per_kg"] > 0
    assert q["date"]
    assert q["source"]
    assert q["market_th"]
    assert q["province_th"]
    assert "รับประกัน" not in q["product_name_th"]  # sanity: real product label
    assert body["disclaimer_th"]


def test_market_prices_cassava():
    res = client.get("/fairprice/market-prices", params={"crop": "cassava", "limit": 1})
    assert res.status_code == 200
    quotes = res.json()["quotes"]
    assert quotes and quotes[0]["price_thb_per_kg"] > 0


def test_market_prices_all_crops_latest_only():
    """No crop filter → one latest quote per mapped NABC crop (not history duplicates)."""
    res = client.get("/fairprice/market-prices", params={"limit": 5})
    assert res.status_code == 200, res.text
    quotes = res.json()["quotes"]
    crops = [q["crop"] for q in quotes]
    assert len(crops) == len(set(crops)), "duplicate crops in latest-all response"
    assert "jasmine_rice" in crops
    assert "cassava" in crops
    assert "maize" in crops
    assert "rubber" in crops
    assert "oil_palm" in crops
    for q in quotes:
        assert q["price_thb_per_kg"] and q["price_thb_per_kg"] > 0
        assert q["product_name_th"] and q["product_name_en"]
        assert q["market_th"] and q["market_en"]
