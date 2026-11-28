"""T2 — financial insights and purchase affordability endpoints."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app import data
from app.models import AffordRequest, AffordabilityResult, InsightsResponse
from app.services.insights import check_affordability, get_insights

router = APIRouter(tags=["insights"])


@router.get("/insights/{farmer_id}", response_model=InsightsResponse)
def insights(farmer_id: str) -> InsightsResponse:
    if not data.get_farmer(farmer_id):
        raise HTTPException(status_code=404, detail="farmer_not_found")
    return get_insights(farmer_id)


@router.post("/insights/{farmer_id}/afford", response_model=AffordabilityResult)
def afford(farmer_id: str, body: AffordRequest) -> AffordabilityResult:
    if not data.get_farmer(farmer_id):
        raise HTTPException(status_code=404, detail="farmer_not_found")
    if body.cost_thb <= 0:
        raise HTTPException(status_code=422, detail="cost_thb_must_be_positive")
    return check_affordability(farmer_id, body.item, body.cost_thb)
