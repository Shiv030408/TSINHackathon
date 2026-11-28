"""T5 — voice/chat agent stubs (returns mock JSON)."""

from __future__ import annotations

from fastapi import APIRouter, File, UploadFile

from app.mock_loader import load_mock
from app.models import AgentChatRequest, AgentChatResponse, AgentVoiceResponse

router = APIRouter(tags=["agent"])


@router.post("/agent/chat", response_model=AgentChatResponse)
def agent_chat(body: AgentChatRequest) -> AgentChatResponse:
    _ = body
    return AgentChatResponse.model_validate(load_mock("agent-chat.json"))


@router.post("/agent/voice", response_model=AgentVoiceResponse)
async def agent_voice(audio: UploadFile = File(...)) -> AgentVoiceResponse:
    _ = await audio.read()
    return AgentVoiceResponse.model_validate(load_mock("agent-voice.json"))
