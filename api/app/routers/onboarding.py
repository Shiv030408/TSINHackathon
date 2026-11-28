"""Onboarding — Gemini vision for satellite parcels + farm record photos."""

from __future__ import annotations

import logging

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from app.models import (
    DetectParcelsResponse,
    ExtractRecordsResponse,
    OrganiseHistoryRequest,
    OrganiseHistoryResponse,
)
from app.services import parcel_detect, records_extract

router = APIRouter(prefix="/onboarding", tags=["onboarding"])
logger = logging.getLogger(__name__)

_ALLOWED_MIME = {
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "image/heic",
    "image/heif",
}
_MAX_BYTES = 12 * 1024 * 1024  # 12 MB per image
_MAX_FILES = 8


def _guess_mime(upload: UploadFile, data: bytes) -> str:
    ctype = (upload.content_type or "").split(";")[0].strip().lower()
    if ctype in _ALLOWED_MIME:
        return "image/jpeg" if ctype == "image/jpg" else ctype
    name = (upload.filename or "").lower()
    if name.endswith(".png"):
        return "image/png"
    if name.endswith(".webp"):
        return "image/webp"
    if name.endswith(".heic") or name.endswith(".heif"):
        return "image/heic"
    # Default JPEG when sniffing fails (Expo often sends application/octet-stream).
    if data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    return "image/jpeg"


@router.post("/detect-parcels", response_model=DetectParcelsResponse)
async def detect_parcels(
    file: UploadFile = File(...),
) -> DetectParcelsResponse:
    """Detect field bounding boxes on a satellite farm screenshot.

    Uses ``GEMINI_API_KEY`` via Gemini vision. Without a key (or on failure),
    returns template boxes so the farmer can still adjust/label crops.
    Crop labels are always chosen in the app — this endpoint only proposes boxes.
    """
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="No readable image bytes")
    if len(data) > _MAX_BYTES:
        raise HTTPException(
            status_code=400,
            detail=f"Image too large (max {_MAX_BYTES // (1024 * 1024)}MB)",
        )
    mime = _guess_mime(file, data)
    return parcel_detect.detect_from_image(data, mime_type=mime)


@router.post("/extract-records", response_model=ExtractRecordsResponse)
async def extract_records(
    files: list[UploadFile] = File(...),
    hint: str | None = Form(default=None),
) -> ExtractRecordsResponse:
    """Extract sales / offers / expenses / loans from receipt photos.

    Always returns ``verified=false``. Without ``GEMINI_API_KEY``, returns an
    empty template fallback so the farmer can enter values manually.
    """
    if not files:
        raise HTTPException(status_code=400, detail="At least one image is required")
    if len(files) > _MAX_FILES:
        raise HTTPException(
            status_code=400, detail=f"Maximum {_MAX_FILES} images per request"
        )

    images: list[tuple[bytes, str]] = []
    for upload in files:
        data = await upload.read()
        if not data:
            continue
        if len(data) > _MAX_BYTES:
            raise HTTPException(
                status_code=400,
                detail=f"Image too large (max {_MAX_BYTES // (1024 * 1024)}MB)",
            )
        images.append((data, _guess_mime(upload, data)))

    if not images:
        raise HTTPException(status_code=400, detail="No readable image bytes")

    return records_extract.extract_from_images(images, hint=hint)


@router.post("/organise-history", response_model=OrganiseHistoryResponse)
def organise_history(body: OrganiseHistoryRequest) -> OrganiseHistoryResponse:
    """Roll confirmed/corrected records into a digital financial history.

    Does not invent prices — only sums fields present on the records.
    ``verified`` is true only when every record is marked verified.
    """
    history = records_extract.organise_history(body.records)
    all_verified = bool(body.records) and all(r.verified for r in body.records)
    return OrganiseHistoryResponse(
        history=history,
        verified=all_verified,
        disclaimer_th=(
            "สรุปจากรายการที่คุณยืนยันแล้วเท่านั้น — ไม่มีการแต่งราคา"
            if all_verified
            else "ยังมีรายการที่ยังไม่ยืนยัน — อย่าใช้เป็นข้อเท็จจริง"
        ),
        disclaimer_en=(
            "Summary from your confirmed records only — no invented prices."
            if all_verified
            else "Some records are still unverified — do not treat as fact."
        ),
    )
