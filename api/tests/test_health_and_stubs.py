"""Smoke tests: every stubbed endpoint returns valid contract-shaped JSON."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health():
    r = client.get("/health")
    assert r.status_code == 200
    body = r.json()
    assert body["ok"] is True
    assert "llm_configured" in body
    assert isinstance(body["llm_configured"], bool)


def test_farmer_summary():
    r = client.get("/farmers/demo-somchai/summary")
    assert r.status_code == 200
    body = r.json()
    assert body["id"] == "demo-somchai"
    assert body["cash_on_hand_thb"] == 8200
    assert body["debt_thb"] == 45000


def test_harvest():
    r = client.get("/harvest/demo-somchai")
    assert r.status_code == 200
    body = r.json()
    assert len(body) == 2
    assert body[0]["crop"] == "jasmine_rice"


def test_assets():
    r = client.get("/assets/demo-somchai")
    assert r.status_code == 200
    body = r.json()
    assert "net_worth_thb" in body
    assert len(body["items"]) >= 1


def test_fairprice():
    r = client.post(
        "/fairprice/compare",
        json={"crop": "jasmine_rice", "quantity_kg": 6000},
    )
    assert r.status_code == 200
    body = r.json()
    assert body["best_buyer_id"] == "buyer-coop-ubon"
    assert body["extra_vs_highest_headline_thb"] > 0


def test_insights():
    r = client.get("/insights/demo-somchai")
    assert r.status_code == 200
    body = r.json()
    assert len(body["cashflow_6m"]) == 6
    assert any(c["type"] == "upcoming_expense" for c in body["cards"])


def test_afford():
    r = client.post(
        "/insights/demo-somchai/afford",
        json={"item": "รถไถเดินตาม", "cost_thb": 45000},
    )
    assert r.status_code == 200
    body = r.json()
    assert body["verdict"] in {"yes", "wait", "no"}
    assert body["cost_thb"] == 45000


def test_agent_chat():
    r = client.post(
        "/agent/chat",
        json={"farmer_id": "demo-somchai", "message": "ขายข้าวตอนนี้ดีไหม"},
    )
    assert r.status_code == 200
    body = r.json()
    assert body["reply_th"]
    assert isinstance(body["used_tools"], list)


def test_agent_voice():
    r = client.post(
        "/agent/voice",
        files={"audio": ("clip.m4a", b"fake-audio", "audio/mp4")},
    )
    assert r.status_code == 200
    body = r.json()
    assert body["transcript_th"]
    assert body["reply_th"]


def test_seed_has_demo_story():
    from app import data

    farmer = data.get_farmer("demo-somchai")
    assert farmer is not None
    assert farmer["cash_on_hand_thb"] < 18000  # tight vs school fees

    buyers = data.get_buyers("jasmine_rice")
    assert len(buyers) == 4
    top_sticker = max(buyers, key=lambda b: b["offer_thb_per_kg"])
    assert top_sticker["id"] == "buyer-mill-bangkok"
    assert top_sticker["distance_km"] > 50
    assert top_sticker["days_to_payment"] > 14

    expenses = data.get_upcoming_expenses("demo-somchai")
    school = next(e for e in expenses if "เทอม" in e["label"] or "school" in e["label"].lower())
    assert school["amount_thb"] == 18000
    assert school["due_date"].startswith("2026-02")

    prices = data.get_market_prices("jasmine_rice")
    assert len(prices) == 150
