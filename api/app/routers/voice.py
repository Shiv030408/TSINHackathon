"""T5 — Thai voice/chat agent endpoints."""

from __future__ import annotations

from fastapi import APIRouter, File, Form, UploadFile

from app.models import AgentChatRequest, AgentChatResponse, AgentVoiceResponse
from app.services import agent as agent_service

router = APIRouter(tags=["agent"])


@router.post("/agent/chat", response_model=AgentChatResponse)
def agent_chat(body: AgentChatRequest) -> AgentChatResponse:
    return agent_service.chat(body.farmer_id, body.message)


@router.post("/agent/voice", response_model=AgentVoiceResponse)
async def agent_voice(
    audio: UploadFile = File(...),
    farmer_id: str = Form("demo-somchai"),
) -> AgentVoiceResponse:
    audio_bytes = await audio.read()
    result = agent_service.handle_voice(farmer_id, audio_bytes)
    return AgentVoiceResponse.model_validate(result)
