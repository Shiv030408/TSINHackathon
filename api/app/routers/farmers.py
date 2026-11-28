"""T1 — farmer summary (stubbed to mock / seed)."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app import data
from app.mock_loader import load_mock
from app.models import FarmerSummary

router = APIRouter(tags=["farmers"])


@router.get("/farmers/{farmer_id}/summary", response_model=FarmerSummary)
def farmer_summary(farmer_id: str) -> FarmerSummary:
    farmer = data.get_farmer(farmer_id)
    if farmer:
        return FarmerSummary.model_validate(farmer)
    # Fall back to demo mock so screens keep working
    mock = load_mock("farmers-summary.json")
    if mock.get("id") == farmer_id or farmer_id == "demo-somchai":
        return FarmerSummary.model_validate(mock)
    raise HTTPException(status_code=404, detail="farmer_not_found")
