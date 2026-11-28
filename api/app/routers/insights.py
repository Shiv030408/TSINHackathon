"""T2 — insights stubs (returns mock JSON)."""

from __future__ import annotations

from fastapi import APIRouter

from app.mock_loader import load_mock
from app.models import AffordabilityResult, AffordRequest, InsightsResponse

router = APIRouter(tags=["insights"])


@router.get("/insights/{farmer_id}", response_model=InsightsResponse)
def get_insights(farmer_id: str) -> InsightsResponse:
    _ = farmer_id
    return InsightsResponse.model_validate(load_mock("insights.json"))


@router.post("/insights/{farmer_id}/afford", response_model=AffordabilityResult)
def check_afford(farmer_id: str, body: AffordRequest) -> AffordabilityResult:
    _ = farmer_id
    mock = load_mock("afford.json")
    result = AffordabilityResult.model_validate(mock)
    # Echo request fields so the UI can show what was asked
    return result.model_copy(update={"item": body.item, "cost_thb": body.cost_thb})
