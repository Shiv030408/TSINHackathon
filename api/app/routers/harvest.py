"""T3 — harvest prediction stub (returns mock JSON)."""

from __future__ import annotations

from fastapi import APIRouter

from app.mock_loader import load_mock
from app.models import HarvestPrediction

router = APIRouter(tags=["harvest"])


@router.get("/harvest/{farmer_id}", response_model=list[HarvestPrediction])
def get_harvest(farmer_id: str) -> list[HarvestPrediction]:
    _ = farmer_id  # stub ignores id; real logic lands in T3
    raw = load_mock("harvest.json")
    return [HarvestPrediction.model_validate(item) for item in raw]
