"""T5 agent tool routing + bilingual chat/voice endpoints."""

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


def test_heuristic_sell_now_tools_english():
    tools = agent_service._heuristic_tools("Sell rice now, or wait a month?")
    names = {t["name"] for t in tools}
    assert "get_harvest" in names
    assert "get_insights" in names


def test_heuristic_afford_tools():
    tools = agent_service._heuristic_tools("ซื้อรถไถ 45000 ได้ไหม")
    names = {t["name"] for t in tools}
    assert "check_affordability" in names
    afford = next(t for t in tools if t["name"] == "check_affordability")
    assert afford["args"]["cost_thb"] == 45000


def test_heuristic_afford_tools_english():
    tools = agent_service._heuristic_tools(
        "Can I afford a ฿45,000 walk-behind tractor?"
    )
    names = {t["name"] for t in tools}
    assert "check_affordability" in names


def test_heuristic_buyer_tools():
    tools = agent_service._heuristic_tools("ขายให้ใครดี สหกรณ์หรือโรงสี")
    names = {t["name"] for t in tools}
    assert "compare_prices" in names


def test_detect_lang_thai_and_english():
    assert agent_service.detect_lang("ขายข้าวตอนนี้ดีไหม") == "th"
    assert agent_service.detect_lang("Sell rice now?") == "en"
    assert agent_service.detect_lang("Sell rice", prefer_lang="th") == "th"
    assert agent_service.detect_lang("ขายข้าว", prefer_lang="en") == "en"


def test_chat_uses_tools_and_thai_reply():
    result = agent_service.chat(
        "demo-somchai", "ขายข้าวตอนนี้ดีไหม หรือรออีกเดือน?"
    )
    assert result.reply_th
    assert result.reply_en
    assert len(result.used_tools) >= 1
    assert "get_harvest" in result.used_tools or "get_insights" in result.used_tools


def test_chat_english_prefer_lang():
    result = agent_service.chat(
        "demo-somchai",
        "Sell rice now, or wait a month?",
        prefer_lang="en",
    )
    assert result.reply_en
    assert result.reply_th
    assert len(result.used_tools) >= 1
    # Canned bilingual fallback should mention January / harvest economics
    assert any(
        token in result.reply_en.lower()
        for token in ("january", "harvest", "14.5", "co-op", "ubon", "sell")
    )


def test_chat_afford_chip():
    result = agent_service.chat(
        "demo-somchai", "ซื้อรถไถเดินตาม ฿45,000 ได้ไหม"
    )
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


def test_chat_endpoint_prefer_lang_en():
    r = client.post(
        "/agent/chat",
        json={
            "farmer_id": "demo-somchai",
            "message": "How much should I save each month?",
            "prefer_lang": "en",
        },
    )
    assert r.status_code == 200
    body = r.json()
    assert body["reply_en"]
    assert body["reply_th"]
    assert "get_insights" in body["used_tools"]
    assert "save" in body["reply_en"].lower() or "฿" in body["reply_en"]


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


def test_voice_endpoint_prefer_lang_en_fallback():
    r = client.post(
        "/agent/voice",
        files={"audio": ("clip.m4a", b"fake-audio", "audio/mp4")},
        data={"farmer_id": "demo-somchai", "prefer_lang": "en"},
    )
    assert r.status_code == 200
    body = r.json()
    # Without an API key, English STT falls back to the EN demo question
    assert "Sell" in body["transcript_th"] or "rice" in body["transcript_th"].lower()
    assert body["reply_en"]
    assert body["reply_th"]
