"""T4 — fair price compare stub (returns mock JSON)."""

from __future__ import annotations

from fastapi import APIRouter

from app.mock_loader import load_mock
from app.models import FairPriceRequest, FairPriceResult

router = APIRouter(tags=["fairprice"])


@router.post("/fairprice/compare", response_model=FairPriceResult)
def compare(body: FairPriceRequest) -> FairPriceResult:
    _ = body  # stub; T4 wires real calculator
    return FairPriceResult.model_validate(load_mock("fairprice.json"))
