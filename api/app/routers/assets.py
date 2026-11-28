"""T3 — asset overview stub (returns mock JSON)."""

from __future__ import annotations

from fastapi import APIRouter

from app.mock_loader import load_mock
from app.models import AssetOverview

router = APIRouter(tags=["assets"])


@router.get("/assets/{farmer_id}", response_model=AssetOverview)
def get_assets(farmer_id: str) -> AssetOverview:
    _ = farmer_id
    return AssetOverview.model_validate(load_mock("assets.json"))
