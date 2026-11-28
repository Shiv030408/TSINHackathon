"""T5 agent tool routing + chat/voice endpoints."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import app
from app.services import agent as agent_service

client = TestClient(app)


def test_heuristic_sell_now_tools():
    tools = agent_service._heuristic_tools("ขายข้าวตอนนี้ดีไหม หรือรออีกเดือน?")
    names = {t["name"] for t in tools}
    assert "get_harvest" in names
    assert "get_insights" in names


def test_heuristic_afford_tools():
    tools = agent_service._heuristic_tools("ซื้อรถไถ 45000 ได้ไหม")
    names = {t["name"] for t in tools}
    assert "check_affordability" in names
    afford = next(t for t in tools if t["name"] == "check_affordability")
    assert afford["args"]["cost_thb"] == 45000


def test_heuristic_buyer_tools():
    tools = agent_service._heuristic_tools("ขายให้ใครดี สหกรณ์หรือโรงสี")
    names = {t["name"] for t in tools}
    assert "compare_prices" in names


def test_chat_uses_tools_and_thai_reply():
    result = agent_service.chat("demo-somchai", "ขายข้าวตอนนี้ดีไหม หรือรออีกเดือน?")
    assert result.reply_th
    assert result.reply_en
    assert len(result.used_tools) >= 1
    assert "get_harvest" in result.used_tools or "get_insights" in result.used_tools


def test_chat_afford_chip():
    result = agent_service.chat("demo-somchai", "ซื้อรถไถเดินตาม ฿45,000 ได้ไหม")
    assert result.reply_th
    assert "check_affordability" in result.used_tools


def test_chat_endpoint():
    r = client.post(
        "/agent/chat",
        json={
            "farmer_id": "demo-somchai",
            "message": "ควรออมเดือนละเท่าไหร่",
        },
    )
    assert r.status_code == 200
    body = r.json()
    assert body["reply_th"]
    assert body["reply_en"]
    assert isinstance(body["used_tools"], list)
    assert "get_insights" in body["used_tools"]


def test_voice_endpoint_fallback_transcript():
    r = client.post(
        "/agent/voice",
        files={"audio": ("clip.m4a", b"fake-audio", "audio/mp4")},
        data={"farmer_id": "demo-somchai"},
    )
    assert r.status_code == 200
    body = r.json()
    assert body["transcript_th"]
    assert body["reply_th"]
    assert body["reply_en"]
