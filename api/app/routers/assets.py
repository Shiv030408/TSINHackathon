from fastapi import APIRouter

from app.services import assets as assets_service

router = APIRouter(prefix="/assets", tags=["assets"])


@router.get("/{farmer_id}")
def get_assets(farmer_id: str) -> dict:
    return assets_service.overview(farmer_id)
