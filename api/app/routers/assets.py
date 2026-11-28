"""T3 — asset overview (deterministic, see app/services/assets.py)."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app import data
from app.models import AssetOverview, CashShortfallResponse
from app.services import assets as assets_service
from app.services import shortfall as shortfall_service

router = APIRouter(tags=["assets"])


@router.get("/assets/{farmer_id}", response_model=AssetOverview)
def get_assets(farmer_id: str) -> AssetOverview:
    farmer = data.get_farmer(farmer_id)
    if farmer is None:
        raise HTTPException(status_code=404, detail="FARMER_NOT_FOUND")
    return AssetOverview.model_validate(assets_service.overview(farmer_id, farmer=farmer))


@router.get("/assets/{farmer_id}/shortfall", response_model=CashShortfallResponse)
def get_shortfall(farmer_id: str) -> CashShortfallResponse:
    """Deterministic liquid cash vs upcoming expenses / projected low balance."""
    try:
        raw = shortfall_service.cash_shortfall(farmer_id)
    except ValueError as exc:
        if str(exc) == "FARMER_NOT_FOUND":
            raise HTTPException(status_code=404, detail="FARMER_NOT_FOUND") from exc
        raise
    return CashShortfallResponse.model_validate(raw)
