"""HarvestLens FastAPI entrypoint — all routers stubbed to shared/mock JSON."""

from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import llm
from app.models import HealthResponse
from app.routers import (
    assets,
    fairprice,
    farmers,
    harvest,
    insights,
    onboarding,
    userdata,
    voice,
)

app = FastAPI(title="HarvestLens API", version="0.1.0")

# Hackathon: allow Expo Go / any origin. credentials=False required with "*".
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(farmers.router)
app.include_router(harvest.router)
app.include_router(assets.router)
app.include_router(fairprice.router)
app.include_router(insights.router)
app.include_router(onboarding.router)
app.include_router(voice.router)
app.include_router(userdata.router)


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(ok=True, llm_configured=llm.llm_configured())
