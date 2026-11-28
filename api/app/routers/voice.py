"""T5 — bilingual voice/chat agent endpoints."""

from __future__ import annotations

import base64
import os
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
    """Spoken replies: ElevenLabs first (EN/TH premade voices), then OpenAI TTS.

    Avoids on-device robot speech when cloud TTS can still produce audio.
    """
    text = (body.text or "").strip()
    if not text:
        return AgentTtsResponse(audio_base64="", content_type="audio/mpeg", source="none")

    eleven_err: str | None = None
    if llm.elevenlabs_configured():
        try:
            audio = llm.synthesize(
                text,
                lang=body.lang,
                timeout=llm.TTS_TIMEOUT_S,
                raise_on_error=True,
            )
            if audio:
                return AgentTtsResponse(
                    audio_base64=base64.b64encode(audio).decode("ascii"),
                    content_type="audio/mpeg",
                    source="elevenlabs",
                )
            eleven_err = "ElevenLabs returned empty audio"
        except llm.LlmTimeoutError as exc:
            eleven_err = str(exc)
        except llm.LlmError as exc:
            eleven_err = str(exc)

    # OpenAI TTS fallback — better than expo-speech when ElevenLabs is 402/404/quota.
    if llm.llm_configured() and os.getenv("OPENAI_API_KEY", "").strip():
        try:
            audio = llm.synthesize_openai(
                text,
                lang=body.lang,
                timeout=llm.TTS_TIMEOUT_S,
                raise_on_error=True,
            )
            if audio:
                return AgentTtsResponse(
                    audio_base64=base64.b64encode(audio).decode("ascii"),
                    content_type="audio/mpeg",
                    source="openai",
                )
        except llm.LlmTimeoutError as exc:
            raise HTTPException(
                status_code=504,
                detail=eleven_err or str(exc),
            ) from exc
        except llm.LlmError as exc:
            detail = "; ".join(x for x in (eleven_err, str(exc)) if x)
            raise HTTPException(status_code=502, detail=detail or str(exc)) from exc

    if eleven_err:
        raise HTTPException(status_code=502, detail=eleven_err)
    return AgentTtsResponse(audio_base64="", content_type="audio/mpeg", source="none")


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
    """Hold-to-talk: bilingual Whisper STT (TH or EN), then agent chat.

    ``prefer_lang`` biases reply text only — it does not lock STT language.
    """
    audio_bytes = await audio.read()
    try:
        result = agent_service.handle_voice(
            farmer_id, audio_bytes, prefer_lang=prefer_lang
        )
    except agent_service.AgentLlmUnavailable as exc:
        raise _agent_http_error(exc) from exc
    return AgentVoiceResponse.model_validate(result)
