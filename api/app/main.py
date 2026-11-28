"""HarvestLens FastAPI entrypoint — all routers stubbed to shared/mock JSON."""

from __future__ import annotations

import math
from typing import Any

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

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



def _json_safe(value: Any) -> Any:
    """NaN / Infinity are not valid JSON: show them as strings."""
    if isinstance(value, float) and not math.isfinite(value):
        return str(value)
    if isinstance(value, dict):
        return {k: _json_safe(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_json_safe(v) for v in value]
    return value


@app.exception_handler(RequestValidationError)
async def validation_error(_request: Request, exc: RequestValidationError) -> JSONResponse:
    # FastAPI's default 422 echoes the bad input back; a NaN/Infinity body (which
    # Python's JSON parser accepts) then made the error response itself crash (500).
    return JSONResponse(status_code=422,
                        content={"detail": _json_safe(jsonable_encoder(exc.errors()))})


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
