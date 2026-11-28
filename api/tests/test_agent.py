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
    # Canned bilingual fallback should mention harvest economics
    assert any(
        token in result.reply_en.lower()
        for token in ("december", "harvest", "15.5", "co-op", "ubon", "sell")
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
    # Without an API key, empty STT uses EN demo transcript when prefer_lang=en
    assert "Sell" in body["transcript_th"] or "rice" in body["transcript_th"].lower()
    assert body["reply_en"]
    assert body["reply_th"]
    assert body["source"] == "fallback"


def test_voice_stt_is_bilingual_auto_detect():
    """Mic STT must not force Whisper language from prefer_lang (TH or EN OK)."""
    from app.models import AgentChatResponse

    # >800 bytes so we don't hit the tiny-clip short-circuit.
    audio = b"fake-audio-bytes-for-whisper-stt-test" * 40
    with patch("app.llm.transcribe", return_value="Sell rice now?") as mock_stt, patch(
        "app.llm.llm_configured", return_value=True
    ), patch("app.llm.agent_fallback_allowed", return_value=False), patch(
        "app.services.agent.chat",
        return_value=AgentChatResponse(
            reply_th="ขายได้",
            reply_en="You can sell.",
            used_tools=[],
            source="fallback",
        ),
    ):
        r = client.post(
            "/agent/voice",
            files={"audio": ("clip.m4a", audio, "audio/mp4")},
            data={"farmer_id": "demo-somchai", "prefer_lang": "th"},
        )
    assert r.status_code == 200
    body = r.json()
    assert body["transcript_th"] == "Sell rice now?"
    mock_stt.assert_called_once()
    # Bilingual: language must be omitted / None so Whisper auto-detects.
    assert mock_stt.call_args.kwargs.get("lang") is None


def test_voice_tiny_clip_returns_no_speech_when_fallback_off():
    with patch("app.llm.llm_configured", return_value=True), patch(
        "app.llm.agent_fallback_allowed", return_value=False
    ):
        r = client.post(
            "/agent/voice",
            files={"audio": ("clip.m4a", b"tiny", "audio/mp4")},
            data={"farmer_id": "demo-somchai"},
        )
    assert r.status_code == 503
    assert "NO_SPEECH" in r.json()["detail"]


def test_voice_empty_stt_retries_with_prefer_lang():
    from app.models import AgentChatResponse

    audio = b"x" * 1200
    calls: list[object] = []

    def fake_transcribe(audio_bytes, lang=None, **kwargs):
        calls.append(lang)
        if lang is None:
            return ""
        return "ขายข้าวตอนนี้ดีไหม"

    with patch("app.llm.transcribe", side_effect=fake_transcribe), patch(
        "app.llm.llm_configured", return_value=True
    ), patch("app.llm.agent_fallback_allowed", return_value=False), patch(
        "app.services.agent.chat",
        return_value=AgentChatResponse(
            reply_th="รอเกี่ยว",
            reply_en="Wait for harvest.",
            used_tools=["get_harvest"],
            source="llm",
        ),
    ):
        r = client.post(
            "/agent/voice",
            files={"audio": ("clip.m4a", audio, "audio/mp4")},
            data={"farmer_id": "demo-somchai", "prefer_lang": "th"},
        )
    assert r.status_code == 200
    assert r.json()["transcript_th"] == "ขายข้าวตอนนี้ดีไหม"
    assert calls == [None, "th"]


def test_agent_status_reports_llm_flag():
    r = client.get("/agent/status")
    assert r.status_code == 200
    body = r.json()
    assert body["ok"] is True
    assert isinstance(body["llm_configured"], bool)
    assert isinstance(body["tts_configured"], bool)
    assert body["provider"]
    assert body["agent_llm_timeout_s"] >= 30.0


def test_tts_endpoint_none_without_key(monkeypatch):
    monkeypatch.delenv("ELEVENLABS_API_KEY", raising=False)
    with patch("app.llm.elevenlabs_configured", return_value=False), patch(
        "app.llm.synthesize", return_value=b""
    ) as synth:
        r = client.post(
            "/agent/tts",
            json={"text": "สวัสดีครับ", "lang": "th"},
        )
    assert r.status_code == 200
    body = r.json()
    assert body["source"] == "none"
    assert body["audio_base64"] == ""
    assert body["content_type"] == "audio/mpeg"
    synth.assert_not_called()


def test_tts_endpoint_elevenlabs_base64():
    fake_mp3 = b"ID3fake-mp3-bytes"
    with patch("app.llm.elevenlabs_configured", return_value=True), patch(
        "app.llm.synthesize", return_value=fake_mp3
    ) as synth:
        r = client.post(
            "/agent/tts",
            json={"text": "Sell after harvest.", "lang": "en"},
        )
    assert r.status_code == 200
    body = r.json()
    assert body["source"] == "elevenlabs"
    assert body["content_type"] == "audio/mpeg"
    import base64

    assert base64.b64decode(body["audio_base64"]) == fake_mp3
    assert synth.call_args.kwargs.get("raise_on_error") is True


def test_tts_endpoint_empty_text_skips_synthesize():
    with patch("app.llm.synthesize", return_value=b"x") as synth:
        r = client.post("/agent/tts", json={"text": "  ", "lang": "th"})
    assert r.status_code == 200
    assert r.json()["source"] == "none"
    synth.assert_not_called()


def test_tts_endpoint_openai_fallback_when_elevenlabs_fails(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "sk-test")
    fake_mp3 = b"ID3openai-mp3"
    with patch("app.llm.elevenlabs_configured", return_value=True), patch(
        "app.llm.llm_configured", return_value=True
    ), patch(
        "app.llm.synthesize",
        side_effect=__import__("app.llm", fromlist=["LlmError"]).LlmError(
            "ElevenLabs 402: quota"
        ),
    ), patch("app.llm.synthesize_openai", return_value=fake_mp3):
        r = client.post(
            "/agent/tts",
            json={"text": "Hello", "lang": "en"},
        )
    assert r.status_code == 200
    body = r.json()
    assert body["source"] == "openai"
    import base64

    assert base64.b64decode(body["audio_base64"]) == fake_mp3


def test_tts_endpoint_502_when_both_tts_fail(monkeypatch):
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    with patch("app.llm.elevenlabs_configured", return_value=True), patch(
        "app.llm.llm_configured", return_value=False
    ), patch(
        "app.llm.synthesize",
        side_effect=__import__("app.llm", fromlist=["LlmError"]).LlmError(
            "TTS failed: HTTP 401"
        ),
    ):
        r = client.post(
            "/agent/tts",
            json={"text": "Hello", "lang": "en"},
        )
    assert r.status_code == 502
    assert "TTS failed" in r.json()["detail"] or "401" in r.json()["detail"]


def test_synthesize_picks_separate_voices(monkeypatch):
    monkeypatch.setenv("ELEVENLABS_API_KEY", "test-key-not-real")
    monkeypatch.setenv("ELEVENLABS_VOICE_ID_EN", "voice-en-id")
    monkeypatch.setenv("ELEVENLABS_VOICE_ID_TH", "voice-th-id")
    captured: list[str] = []

    class FakeResp:
        status_code = 200
        content = b"mp3"
        text = ""

        def raise_for_status(self) -> None:
            return None

    class FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, headers=None, content=None, json=None):
            captured.append(url)
            return FakeResp()

    import app.llm as llm_mod

    with patch("httpx.Client", FakeClient):
        out_en = llm_mod.synthesize("Hello", lang="en")
        out_th = llm_mod.synthesize("สวัสดี", lang="th")
    assert out_en == b"mp3"
    assert out_th == b"mp3"
    assert any("voice-en-id" in u for u in captured)
    assert any("voice-th-id" in u for u in captured)


def test_synthesize_retries_premade_on_402(monkeypatch):
    monkeypatch.setenv("ELEVENLABS_API_KEY", "test-key-not-real")
    monkeypatch.setenv("ELEVENLABS_VOICE_ID_EN", "bad-library-voice")
    calls: list[str] = []

    class FakeResp:
        def __init__(self, code: int, content: bytes = b""):
            self.status_code = code
            self.content = content
            self.text = '{"detail":{"status":"paid_plan_required"}}'

        def raise_for_status(self) -> None:
            if self.status_code >= 400:
                raise RuntimeError(f"HTTP {self.status_code}")

    class FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, headers=None, content=None, json=None):
            calls.append(url)
            if "bad-library-voice" in url:
                return FakeResp(402)
            return FakeResp(200, b"mp3-ok")

    import app.llm as llm_mod

    with patch("httpx.Client", FakeClient):
        out = llm_mod.synthesize("Hello", lang="en")
    assert out == b"mp3-ok"
    assert any("bad-library-voice" in u for u in calls)
    assert any(llm_mod._FALLBACK_VOICE in u for u in calls)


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


def test_chat_uses_single_openai_complete_when_configured():
    """Heuristic tools + exactly one llm.complete reply (no tool-select LLM round)."""
    calls: list[dict] = []

    def fake_complete(
        prompt, json_schema=None, *, system=None, timeout=None, raise_on_error=False
    ):
        calls.append(
            {
                "prompt": prompt[:100],
                "timeout": timeout,
                "raise_on_error": raise_on_error,
            }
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
    assert len(calls) == 1
    assert "get_harvest" in result.used_tools or "get_insights" in result.used_tools
    from app import llm as llm_mod

    assert calls[0]["timeout"] == llm_mod.AGENT_LLM_TIMEOUT_S
    assert calls[0]["raise_on_error"] is True
    assert llm_mod.AGENT_LLM_TIMEOUT_S >= 30.0
    assert len(result.used_tools) <= 2


def test_chat_504_on_llm_timeout_when_configured():
    from app import llm as llm_mod

    with patch("app.llm.llm_configured", return_value=True), patch(
        "app.llm.agent_fallback_allowed", return_value=False
    ), patch(
        "app.llm.complete",
        side_effect=llm_mod.LlmTimeoutError("LLM timed out after 32s"),
    ):
        r = client.post(
            "/agent/chat",
            json={
                "farmer_id": "demo-somchai",
                "message": "ขายข้าวตอนนี้ดีไหม",
            },
        )
    assert r.status_code == 504
    assert "timed out" in r.json()["detail"].lower()


def test_chat_no_silent_fallback_on_empty_llm():
    with patch("app.llm.llm_configured", return_value=True), patch(
        "app.llm.agent_fallback_allowed", return_value=False
    ), patch("app.llm.complete", return_value="{}"):
        r = client.post(
            "/agent/chat",
            json={
                "farmer_id": "demo-somchai",
                "message": "Can I afford a tractor?",
            },
        )
    assert r.status_code == 503
    assert "fallback" in r.json()["detail"].lower() or "LLM" in r.json()["detail"]


def test_heuristic_caps_at_two_tools():
    tools = agent_service._heuristic_tools(
        "ซื้อรถไถ 45000 ได้ไหม ขายข้าวตอนนี้ดีไหม ทรัพย์สินเท่าไหร่"
    )
    assert len(tools) <= 2


def test_meta_question_uses_summary_only():
    tools = agent_service._select_tools("What can you do?", "en")
    assert tools == [{"name": "get_summary", "args": {}}]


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
    assert llm_mod.AGENT_LLM_TIMEOUT_S >= 30.0
