"""T5 — bilingual voice/chat agent endpoints."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, File, Form, UploadFile

from app.models import AgentChatRequest, AgentChatResponse, AgentVoiceResponse
from app.services import agent as agent_service

router = APIRouter(tags=["agent"])


@router.post("/agent/chat", response_model=AgentChatResponse)
def agent_chat(body: AgentChatRequest) -> AgentChatResponse:
    return agent_service.chat(
        body.farmer_id,
        body.message,
        prefer_lang=body.prefer_lang,
    )


@router.post("/agent/voice", response_model=AgentVoiceResponse)
async def agent_voice(
    audio: UploadFile = File(...),
    farmer_id: str = Form("demo-somchai"),
    prefer_lang: Literal["en", "th"] | None = Form(None),
) -> AgentVoiceResponse:
    audio_bytes = await audio.read()
    result = agent_service.handle_voice(
        farmer_id, audio_bytes, prefer_lang=prefer_lang
    )
    return AgentVoiceResponse.model_validate(result)
