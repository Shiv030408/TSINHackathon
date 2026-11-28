"""T3 — asset overview (deterministic, see app/services/assets.py)."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app import data
from app.models import AssetOverview
from app.services import assets as assets_service

router = APIRouter(tags=["assets"])


@router.get("/assets/{farmer_id}", response_model=AssetOverview)
def get_assets(farmer_id: str) -> AssetOverview:
    farmer = data.get_farmer(farmer_id)
    if farmer is None:
        raise HTTPException(status_code=404, detail="FARMER_NOT_FOUND")
    return AssetOverview.model_validate(assets_service.overview(farmer_id, farmer=farmer))
