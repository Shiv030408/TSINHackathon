from fastapi import APIRouter

from app.services import harvest as harvest_service

router = APIRouter(prefix="/harvest", tags=["harvest"])


@router.get("/{farmer_id}")
def get_harvest(farmer_id: str) -> list[dict]:
    return harvest_service.predict(farmer_id)
