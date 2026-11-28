"""Regression tests for the bug sweep (bad numbers, agent routing, affordability, Gemini)."""

from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from app import llm
from app.main import app
from app.services import agent, insights
from app.services.records_extract import _as_float, _as_int

client = TestClient(app, raise_server_exceptions=False)


# ---------------------------------------------------------------- request validation

@pytest.mark.parametrize("body", [
    '{"crop": "jasmine_rice", "quantity_kg": NaN}',
    '{"crop": "jasmine_rice", "quantity_kg": Infinity}',
    '{"crop": "jasmine_rice", "quantity_kg": 1e308}',
])
def test_non_finite_or_huge_numbers_are_422_not_500(body):
    r = client.post("/harvest/income-calc", content=body,
                    headers={"Content-Type": "application/json"})
    assert r.status_code == 422, r.text


@pytest.mark.parametrize("extra", [{"truck_capacity_kg": 0}, {"transport_cost_per_km_thb": -12}])
def test_fairprice_bad_truck_settings_are_422(extra):
    r = client.post("/fairprice/compare",
                    json={"crop": "jasmine_rice", "quantity_kg": 6000, **extra})
    assert r.status_code == 422, r.text
    r = client.post("/fairprice/analyse-offer",
                    json={"crop": "jasmine_rice", "quantity_kg": 6000,
                          "offer_thb_per_kg": 15, **extra})
    assert r.status_code == 422, r.text


def test_records_extract_drops_non_finite_numbers():
    assert _as_float("nan") is None
    assert _as_float("inf") is None
    assert _as_int("1e400") is None
    assert _as_int("12.6") == 13


# ---------------------------------------------------------------- agent routing

def _tool_names(message):
    return [t["name"] for t in agent._heuristic_tools(message)]


def test_thai_best_buyer_chip_goes_to_fairprice_not_affordability():
    names = _tool_names("ผู้ซื้อดีสุด?")
    assert "compare_prices" in names
    assert "check_affordability" not in names


def test_thai_buy_chip_still_checks_affordability():
    assert "check_affordability" in _tool_names("ซื้อ ฿45k ได้?")


@pytest.mark.parametrize("message,cost", [
    ("Afford ฿45k?", 45000),
    ("ซื้อ 4.5 หมื่น ได้ไหม", 45000),
    ("Can I afford 2 tractors at 45,000 each?", 45000),
    ("Can I afford a 1.2 million baht truck?", 1_200_000),
    ("Can I afford it?", 45000),
])
def test_affordability_cost_parsing(message, cost):
    call = next(t for t in agent._heuristic_tools(message) if t["name"] == "check_affordability")
    assert call["args"]["cost_thb"] == cost


def test_baht_sign_does_not_make_english_thai():
    assert agent.detect_lang("Afford ฿45k?") == "en"
    assert agent.detect_lang("ซื้อ ฿45k ได้?") == "th"


def test_cassava_buyer_question_does_not_show_rice_mills():
    call = next(t for t in agent._heuristic_tools("Who buys cassava best?")
                if t["name"] == "compare_prices")
    assert call["args"]["crop"] == "cassava"
    result = agent._tool_compare_prices("demo-somchai", crop="cassava", quantity_kg=6000)
    assert all(o.get("crop", "cassava") == "cassava" for o in result.get("offers") or [])
    if not result.get("offers"):
        th, en = agent._template_reply("Who buys cassava best?", ["compare_prices"],
                                       {"compare_prices": result})
        assert "No buyer offers" in en


def test_agent_savings_matches_home_screen_number():
    cashflow = insights.project_cashflow("demo-somchai")
    expected = insights._facts("demo-somchai", cashflow)["suggested_monthly_saving_thb"]
    got = agent._tool_get_insights("demo-somchai")["suggested_monthly_saving_thb"]
    assert got == expected


def test_compare_reply_without_extra_does_not_say_zero_more():
    fp = {"best_buyer_id": "b1", "extra_vs_highest_headline_thb": 0,
          "offers": [{"buyer_id": "b1", "buyer_name": "สหกรณ์", "buyer_name_en": "Co-op",
                      "net_thb": 1000}]}
    th, en = agent._template_reply("Best buyer?", ["compare_prices"], {"compare_prices": fp})
    assert "฿0" not in en and "฿0" not in th


# ---------------------------------------------------------------- affordability

def test_affordability_checks_every_later_month():
    """A purchase that fits this month but drives a later month below the buffer
    must not be approved for this month."""
    from app.models import CashflowMonth

    months = [CashflowMonth(month=f"2026-0{i}", income_thb=inc, expenses_thb=exp, balance_thb=0)
              for i, (inc, exp) in enumerate([(50_000, 0), (0, 0), (0, 60_000)], start=1)]
    with patch.object(insights, "project_cashflow", return_value=months), \
         patch.object(insights, "_monthly_buffer", return_value=1_000), \
         patch.object(insights.data, "get_farmer",
                      return_value={"cash_on_hand_thb": 20_000, "savings_thb": 0}):
        # Balances: now 20k, Jan 70k, Feb 70k, Mar 10k. A 30k purchase in Jan
        # leaves Mar at -20k, so it is never affordable within the projection.
        result = insights.check_affordability("x", "tractor", 30_000)
        assert result["verdict"] == "no"
        # 5k fits every month (lowest 10k - 5k >= 1k buffer): yes, now.
        assert insights.check_affordability("x", "tool", 5_000)["verdict"] == "yes"


def test_perishable_card_text_is_crop_specific():
    base = {"lowest_balance_month": "2026-01", "lowest_balance_thb": 1000,
            "suggested_monthly_saving_thb": 0, "cashflow_6m": [], "next_large_expense": None}
    sale = {"price_thb_per_kg": 5.0, "harvest_date": "2026-03-01", "income_low_thb": 1,
            "income_high_thb": 2, "income_expected_thb": 1, "storable": False}
    cards = insights._template_cards({**base, "harvest_sales": [
        {**sale, "crop": "oil_palm", "name_th": "ปาล์ม", "name_en": "Oil palm"},
        {**sale, "crop": "cassava", "name_th": "มัน", "name_en": "Cassava"},
    ]})
    by_id = {c.id: c for c in cards}
    assert "roots" not in by_id["sell-oil_palm"].body_en
    assert "mill" in by_id["sell-oil_palm"].body_en
    assert "roots" in by_id["sell-cassava"].body_en


# ---------------------------------------------------------------- Gemini

def test_gemini_key_goes_in_header_not_url(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "secret-key-123")
    monkeypatch.delenv("GEMINI_MODEL", raising=False)
    url = llm._gemini_url()
    assert "secret-key-123" not in url and "key=" not in url
    assert "gemini-1.5" not in url
    assert llm._gemini_headers("secret-key-123")["x-goog-api-key"] == "secret-key-123"


def test_gemini_text_joins_parts_and_skips_thoughts():
    payload = {"candidates": [{"content": {"parts": [
        {"text": "thinking", "thought": True}, {"text": '{"a":'}, {"text": " 1}"}]}}]}
    assert llm._gemini_text(payload) == '{"a": 1}'
