"""T3 — harvest prediction (deterministic, see app/services/harvest.py)."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app import data
from app.models import HarvestIncomeRequest, HarvestIncomeResponse, HarvestPrediction
from app.services import harvest as harvest_service
from app.services import income_calc

router = APIRouter(tags=["harvest"])


@router.get("/harvest/{farmer_id}", response_model=list[HarvestPrediction])
def get_harvest(farmer_id: str) -> list[HarvestPrediction]:
    if data.get_farmer(farmer_id) is None:
        raise HTTPException(status_code=404, detail="FARMER_NOT_FOUND")
    preds = harvest_service.predict(farmer_id)
    return [HarvestPrediction.model_validate(p) for p in preds]


@router.post("/harvest/income-calc", response_model=HarvestIncomeResponse)
def income_calc_endpoint(body: HarvestIncomeRequest) -> HarvestIncomeResponse:
    """Farmer-entered quantity × price. Never invents yield."""
    try:
        raw = income_calc.calculate_income(
            body.crop, body.quantity_kg, body.price_thb_per_kg
        )
    except ValueError as exc:
        detail = str(exc)
        status = 404 if detail == "NO_PRICE_AVAILABLE" else 400
        raise HTTPException(status_code=status, detail=detail) from exc
    return HarvestIncomeResponse.model_validate(raw)
