"""Router tests for POST /fairprice/compare (engine injected via sys.modules)."""

from __future__ import annotations

import sys
import time
import types
from typing import Any

import pytest
from fastapi.testclient import TestClient
from pydantic import BaseModel

from app import llm
from app.main import app
from app.mock_loader import load_mock
from app.routers import fairprice as router_mod

client = TestClient(app)

ENGINE = "app.services.fairprice"
REQ = {"crop": "jasmine_rice", "quantity_kg": 6000}


# --- fake engine -----------------------------------------------------------


class FakeBuyer(BaseModel):
    id: str
    name: str
    crop: str
    distance_km: float
    offer_thb_per_kg: float
    days_to_payment: int


class FakeCompareInput(BaseModel):
    crop: str
    quantity_kg: float
    buyers: list[FakeBuyer]
    transport_cost_per_km_thb: float = 12.0
    truck_capacity_kg: float = 5000.0
    round_trip: bool = True
    monthly_interest_rate_pct: float = 1.5


class FakeOffer(BaseModel):
    buyer_id: str
    buyer_name: str
    offer_thb_per_kg: float
    gross_thb: int
    transport_thb: int
    commission_thb: int = 0
    fixed_fees_thb: int = 0
    quality_deduction_thb: int = 0
    payment_delay_cost_thb: int = 0
    net_thb: int
    net_thb_per_kg: float
    days_to_payment: int
    rank: int
    reason_codes: list[str]


class FakeResult(BaseModel):
    best_buyer_id: str
    offers: list[FakeOffer]
    extra_vs_worst_thb: int
    extra_vs_highest_headline_thb: int
    summary_th: str = ""


def _fake_compare(inp: FakeCompareInput) -> FakeResult:
    """Tiny stand-in: net = gross - one-way transport (distance * rate)."""
    buyers = [b for b in inp.buyers if b.crop == inp.crop]
    if not buyers:
        raise ValueError("NO_BUYERS_FOR_CROP")
    rows = []
    for b in buyers:
        gross = round(b.offer_thb_per_kg * inp.quantity_kg)
        transport = round(b.distance_km * inp.transport_cost_per_km_thb * 100)
        net = gross - transport
        rows.append((b, gross, transport, net))
    rows.sort(key=lambda r: -r[3])
    headline = max(rows, key=lambda r: r[0].offer_thb_per_kg)
    offers = [
        FakeOffer(
            buyer_id=b.id,
            buyer_name=b.name,
            offer_thb_per_kg=b.offer_thb_per_kg,
            gross_thb=gross,
            transport_thb=transport,
            payment_delay_cost_thb=7,
            net_thb=net,
            net_thb_per_kg=round(net / inp.quantity_kg, 2),
            days_to_payment=b.days_to_payment,
            rank=i + 1,
            reason_codes=["HIGHEST_NET"] if i == 0 else [],
        )
        for i, (b, gross, transport, net) in enumerate(rows)
    ]
    return FakeResult(
        best_buyer_id=offers[0].buyer_id,
        offers=offers,
        extra_vs_worst_thb=rows[0][3] - rows[-1][3],
        extra_vs_highest_headline_thb=rows[0][3] - headline[3],
    )


@pytest.fixture
def engine_calls(monkeypatch) -> list[FakeCompareInput]:
    calls: list[FakeCompareInput] = []

    def compare_offers(inp: FakeCompareInput) -> FakeResult:
        calls.append(inp)
        return _fake_compare(inp)

    fake = types.ModuleType(ENGINE)
    fake.Buyer = FakeBuyer
    fake.CompareInput = FakeCompareInput
    fake.compare_offers = compare_offers
    monkeypatch.setitem(sys.modules, ENGINE, fake)
    return calls


@pytest.fixture
def llm_reply(monkeypatch):
    """Set what llm.complete returns (default ""), recording prompts."""
    state: dict[str, Any] = {"reply": "", "prompts": []}

    def fake_complete(prompt, json_schema=None, *, system=None):
        state["prompts"].append((prompt, system))
        reply = state["reply"]
        if callable(reply):
            return reply(prompt)
        return reply

    monkeypatch.setattr(llm, "complete", fake_complete)
    return state


def _expected_template(body: dict) -> str:
    best = next(o for o in body["offers"] if o["buyer_id"] == body["best_buyer_id"])
    headline = max(body["offers"], key=lambda o: o["offer_thb_per_kg"])
    return router_mod.template_summary(
        best["buyer_name"],
        best["net_thb"],
        headline["buyer_name"],
        body["extra_vs_highest_headline_thb"],
    )


# --- engine missing → mock ---------------------------------------------------


def test_engine_missing_returns_mock(monkeypatch, llm_reply):
    monkeypatch.setitem(sys.modules, ENGINE, None)
    r = client.post("/fairprice/compare", json=REQ)
    assert r.status_code == 200
    body = r.json()
    mock = load_mock("fairprice.json")
    assert body["best_buyer_id"] == mock["best_buyer_id"]
    assert body["summary_th"] == mock["summary_th"]
    assert llm_reply["prompts"] == []


# --- engine present ----------------------------------------------------------


def test_engine_result_and_llm_summary(engine_calls, llm_reply):
    llm_reply["reply"] = "  ขายให้สหกรณ์ดีที่สุดครับ  "
    r = client.post("/fairprice/compare", json=REQ)
    assert r.status_code == 200
    body = r.json()

    expected = _fake_compare(engine_calls[0]).model_dump()
    assert body["best_buyer_id"] == expected["best_buyer_id"]
    assert [o["buyer_id"] for o in body["offers"]] == [
        o["buyer_id"] for o in expected["offers"]
    ]
    assert body["offers"][0]["net_thb"] == expected["offers"][0]["net_thb"]
    assert body["summary_th"] == "ขายให้สหกรณ์ดีที่สุดครับ"

    inp = engine_calls[0]
    assert inp.crop == "jasmine_rice"
    assert inp.quantity_kg == 6000
    assert inp.transport_cost_per_km_thb == 12
    assert inp.truck_capacity_kg == 5000
    assert len(inp.buyers) == 4

    prompt, system = llm_reply["prompts"][0]
    best = body["offers"][0]
    assert best["buyer_name"] in prompt
    assert f"{best['net_thb']:,}" in prompt
    assert system


def test_request_params_reach_engine(engine_calls, llm_reply):
    r = client.post(
        "/fairprice/compare",
        json={**REQ, "transport_cost_per_km_thb": 20, "truck_capacity_kg": 3000},
    )
    assert r.status_code == 200
    assert engine_calls[0].transport_cost_per_km_thb == 20
    assert engine_calls[0].truck_capacity_kg == 3000


def test_buyer_ids_filter_reaches_engine(engine_calls, llm_reply):
    ids = ["buyer-mill-bangkok", "buyer-middle-local"]
    r = client.post("/fairprice/compare", json={**REQ, "buyer_ids": ids})
    assert r.status_code == 200
    assert sorted(b.id for b in engine_calls[0].buyers) == sorted(ids)
    assert sorted(o["buyer_id"] for o in r.json()["offers"]) == sorted(ids)


def test_unknown_crop_is_404(engine_calls, llm_reply):
    r = client.post("/fairprice/compare", json={"crop": "durian", "quantity_kg": 100})
    assert r.status_code == 404
    assert r.json()["detail"] == "NO_BUYERS_FOR_CROP"
    assert engine_calls == []


def test_buyer_ids_matching_nothing_is_404(engine_calls, llm_reply):
    r = client.post("/fairprice/compare", json={**REQ, "buyer_ids": ["nope"]})
    assert r.status_code == 404
    assert r.json()["detail"] == "NO_BUYERS_FOR_CROP"


def test_engine_value_error_is_404(engine_calls, llm_reply, monkeypatch):
    def boom(inp):
        raise ValueError("NO_BUYERS_FOR_CROP")

    monkeypatch.setattr(sys.modules[ENGINE], "compare_offers", boom)
    r = client.post("/fairprice/compare", json=REQ)
    assert r.status_code == 404
    assert r.json()["detail"] == "NO_BUYERS_FOR_CROP"


# --- summary fallbacks -------------------------------------------------------


def test_empty_llm_uses_template(engine_calls, llm_reply):
    llm_reply["reply"] = ""
    body = client.post("/fairprice/compare", json=REQ).json()
    assert body["summary_th"] == _expected_template(body)


def test_too_long_llm_uses_template(engine_calls, llm_reply):
    llm_reply["reply"] = "ก" * 400
    body = client.post("/fairprice/compare", json=REQ).json()
    assert body["summary_th"] == _expected_template(body)


def test_llm_invented_number_uses_template(engine_calls, llm_reply):
    llm_reply["reply"] = "ขายให้สหกรณ์ได้เงิน ฿123,456"
    body = client.post("/fairprice/compare", json=REQ).json()
    assert body["summary_th"] == _expected_template(body)


def test_llm_with_given_numbers_is_kept(engine_calls, llm_reply):
    def reply(prompt):
        # echo back the real best net figure the router passed in
        best_net = _fake_compare(engine_calls[0]).offers[0].net_thb
        return f"ขายให้สหกรณ์ ได้เงิน ฿{best_net:,} ครับ"

    llm_reply["reply"] = reply
    body = client.post("/fairprice/compare", json=REQ).json()
    assert body["summary_th"] == f"ขายให้สหกรณ์ ได้เงิน ฿{body['offers'][0]['net_thb']:,} ครับ"


def test_llm_raises_uses_template(engine_calls, llm_reply):
    def reply(prompt):
        raise RuntimeError("provider down")

    llm_reply["reply"] = reply
    body = client.post("/fairprice/compare", json=REQ).json()
    assert body["summary_th"] == _expected_template(body)


def test_llm_timeout_uses_template(engine_calls, llm_reply, monkeypatch):
    monkeypatch.setattr(router_mod, "SUMMARY_TIMEOUT_S", 0.1)

    def reply(prompt):
        time.sleep(1.0)
        return "ช้าเกินไป"

    llm_reply["reply"] = reply
    start = time.monotonic()
    body = client.post("/fairprice/compare", json=REQ).json()
    assert time.monotonic() - start < 0.9
    assert body["summary_th"] == _expected_template(body)


# --- template unit tests -----------------------------------------------------


def test_template_when_best_beats_headline():
    s = router_mod.template_summary("สหกรณ์อุบล", 79264, "โรงสีกรุงเทพ", 11352)
    assert s == (
        "เลือกสหกรณ์อุบล ได้เงินสุทธิ ฿79,264 มากกว่าขายให้โรงสีกรุงเทพ"
        "ที่ให้ราคาต่อกิโลสูงสุด ฿11,352 เพราะหักค่าขนส่ง ค่าธรรมเนียม และรอเงินน้อยกว่า"
    )


def test_template_when_best_is_headline():
    s = router_mod.template_summary("โรงสีกรุงเทพ", 1234567, "โรงสีกรุงเทพ", 0)
    assert s == "โรงสีกรุงเทพ ให้ราคาสูงสุดและได้เงินสุทธิมากที่สุด ฿1,234,567"
