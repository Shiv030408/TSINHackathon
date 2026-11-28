"""T5 — bilingual voice/chat agent endpoints."""

from __future__ import annotations

import base64
from typing import Literal

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from app import llm
from app.models import (
    AgentChatRequest,
    AgentChatResponse,
    AgentStatusResponse,
    AgentTtsRequest,
    AgentTtsResponse,
    AgentVoiceResponse,
)
from app.services import agent as agent_service

router = APIRouter(tags=["agent"])


@router.get("/agent/status", response_model=AgentStatusResponse)
def agent_status() -> AgentStatusResponse:
    """Cheap probe: is an LLM API key loaded? Never returns the secret."""
    return AgentStatusResponse(
        ok=True,
        llm_configured=llm.llm_configured(),
        provider=llm.provider_name(),
        agent_llm_timeout_s=llm.AGENT_LLM_TIMEOUT_S,
        tts_configured=llm.elevenlabs_configured(),
    )


@router.post("/agent/tts", response_model=AgentTtsResponse)
def agent_tts(body: AgentTtsRequest) -> AgentTtsResponse:
    """ElevenLabs TTS for spoken replies.

    Missing key → empty audio (client may fall back to on-device speech).
    Key set but ElevenLabs fails → HTTP 502 so the client can surface / fall back.
    """
    text = (body.text or "").strip()
    if not text:
        return AgentTtsResponse(audio_base64="", content_type="audio/mpeg", source="none")
    if not llm.elevenlabs_configured():
        return AgentTtsResponse(audio_base64="", content_type="audio/mpeg", source="none")
    try:
        audio = llm.synthesize(
            text,
            lang=body.lang,
            timeout=llm.TTS_TIMEOUT_S,
            raise_on_error=True,
        )
    except llm.LlmTimeoutError as exc:
        raise HTTPException(status_code=504, detail=str(exc)) from exc
    except llm.LlmError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    if not audio:
        raise HTTPException(status_code=502, detail="ElevenLabs returned empty audio")
    return AgentTtsResponse(
        audio_base64=base64.b64encode(audio).decode("ascii"),
        content_type="audio/mpeg",
        source="elevenlabs",
    )


def _agent_http_error(exc: agent_service.AgentLlmUnavailable) -> HTTPException:
    code = getattr(exc, "status_code", 503)
    return HTTPException(status_code=code, detail=str(exc))


@router.post("/agent/chat", response_model=AgentChatResponse)
def agent_chat(body: AgentChatRequest) -> AgentChatResponse:
    try:
        return agent_service.chat(
            body.farmer_id,
            body.message,
            prefer_lang=body.prefer_lang,
        )
    except agent_service.AgentLlmUnavailable as exc:
        raise _agent_http_error(exc) from exc


@router.post("/agent/voice", response_model=AgentVoiceResponse)
async def agent_voice(
    audio: UploadFile = File(...),
    farmer_id: str = Form("demo-somchai"),
    prefer_lang: Literal["en", "th"] | None = Form(None),
) -> AgentVoiceResponse:
    audio_bytes = await audio.read()
    try:
        result = agent_service.handle_voice(
            farmer_id, audio_bytes, prefer_lang=prefer_lang
        )
    except agent_service.AgentLlmUnavailable as exc:
        raise _agent_http_error(exc) from exc
    return AgentVoiceResponse.model_validate(result)
