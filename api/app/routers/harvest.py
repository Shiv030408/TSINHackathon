"""T3 — harvest prediction (deterministic, see app/services/harvest.py)."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app import data
from app.models import HarvestPrediction
from app.services import harvest as harvest_service

router = APIRouter(tags=["harvest"])


@router.get("/harvest/{farmer_id}", response_model=list[HarvestPrediction])
def get_harvest(farmer_id: str) -> list[HarvestPrediction]:
    if data.get_farmer(farmer_id) is None:
        raise HTTPException(status_code=404, detail="FARMER_NOT_FOUND")
    preds = harvest_service.predict(farmer_id)
    return [HarvestPrediction.model_validate(p) for p in preds]
