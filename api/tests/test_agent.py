"""T5 agent tool routing + bilingual chat/voice endpoints."""

from __future__ import annotations

import re
from unittest.mock import patch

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
    assert result.source == "fallback"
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
    assert body["source"] == "fallback"


def test_agent_status_reports_llm_flag():
    r = client.get("/agent/status")
    assert r.status_code == 200
    body = r.json()
    assert body["ok"] is True
    assert isinstance(body["llm_configured"], bool)
    assert body["provider"]


def test_chat_503_when_no_key_and_fallback_disabled(monkeypatch):
    monkeypatch.setenv("USE_AGENT_FALLBACK", "false")
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    with patch("app.llm.llm_configured", return_value=False), patch(
        "app.llm.agent_fallback_allowed", return_value=False
    ):
        r = client.post(
            "/agent/chat",
            json={
                "farmer_id": "demo-somchai",
                "message": "ขายข้าวตอนนี้ดีไหม",
            },
        )
    assert r.status_code == 503
    assert "OPENAI_API_KEY" in r.json()["detail"]


def test_voice_503_when_no_key_and_fallback_disabled():
    with patch("app.llm.llm_configured", return_value=False), patch(
        "app.llm.agent_fallback_allowed", return_value=False
    ):
        r = client.post(
            "/agent/voice",
            files={"audio": ("clip.m4a", b"fake-audio", "audio/mp4")},
            data={"farmer_id": "demo-somchai"},
        )
    assert r.status_code == 503
    assert "OPENAI_API_KEY" in r.json()["detail"]


def test_chat_uses_openai_complete_when_configured():
    """Tool select + reply both go through llm.complete (OpenAI path)."""
    calls: list[dict] = []

    def fake_complete(prompt, json_schema=None, *, system=None, timeout=None):
        calls.append({"prompt": prompt[:80], "timeout": timeout})
        if json_schema and "tools" in str(json_schema):
            return (
                '{"tools":[{"name":"get_harvest","args":{}},'
                '{"name":"get_insights","args":{}}]}'
            )
        return (
            '{"reply_th":"ขายหลังเกี่ยวได้ครับ",'
            '"reply_en":"Sell after harvest."}'
        )

    with patch("app.llm.llm_configured", return_value=True), patch(
        "app.llm.agent_fallback_allowed", return_value=False
    ), patch("app.llm.complete", side_effect=fake_complete):
        result = agent_service.chat(
            "demo-somchai", "ขายข้าวตอนนี้ดีไหม หรือรออีกเดือน?"
        )

    assert result.source == "llm"
    assert "Sell after harvest" in result.reply_en
    assert len(calls) >= 2  # tool selection + final reply
    assert "get_harvest" in result.used_tools or "get_insights" in result.used_tools
    # Agent tool-select + final reply must use AGENT_LLM_TIMEOUT_S (insights tools
    # may also call complete with the default 8s — that is fine).
    from app import llm as llm_mod

    agent_calls = [
        c
        for c in calls
        if "Choose which tools" in c["prompt"] or "Using ONLY these tool results" in c["prompt"]
    ]
    assert len(agent_calls) >= 2
    assert all(c["timeout"] == llm_mod.AGENT_LLM_TIMEOUT_S for c in agent_calls)
    assert llm_mod.AGENT_LLM_TIMEOUT_S >= 20.0


# Thai letters/digits; U+0E3F (฿ baht sign) is allowed in English copy.
_THAI_LETTERS = re.compile(r"[฀-฾เ-๿]")


def _fallback_chat_en(message: str):
    with patch("app.llm.llm_configured", return_value=False), patch(
        "app.llm.agent_fallback_allowed", return_value=True
    ):
        return agent_service.chat("demo-somchai", message, prefer_lang="en")


def test_fallback_buyer_reply_en_has_english_name():
    result = _fallback_chat_en("Which buyer pays the best net?")
    assert result.source == "fallback"
    assert "compare_prices" in result.used_tools
    assert "Ubon Agricultural Coop" in result.reply_en
    assert not _THAI_LETTERS.search(result.reply_en), result.reply_en
    assert result.reply_th  # Thai reply still uses the Thai name


def test_fallback_tractor_reply_en_has_english_item():
    result = _fallback_chat_en("Can I afford a ฿45,000 walk-behind tractor?")
    assert result.source == "fallback"
    assert "check_affordability" in result.used_tools
    assert "walk-behind tractor" in result.reply_en
    assert not _THAI_LETTERS.search(result.reply_en), result.reply_en
    assert "รถไถเดินตาม" in result.reply_th


def test_agent_timeout_constants():
    from app import llm as llm_mod

    assert llm_mod.LLM_TIMEOUT_S == 8.0
    assert llm_mod.AGENT_LLM_TIMEOUT_S >= 20.0
