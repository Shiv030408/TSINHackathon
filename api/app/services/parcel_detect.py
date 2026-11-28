"""Detect farm field bounding boxes from a satellite screenshot via Gemini vision.

Returns normalized 0–1 boxes (top-left origin). Crop labels are left to the
farmer — this service only proposes boxes.
"""

from __future__ import annotations

import json
import logging
import os
import re
import uuid
from typing import Any

from app import llm
from app.models import DetectedParcel, DetectParcelsResponse, ParcelBoxNorm

logger = logging.getLogger(__name__)

DETECT_TIMEOUT_S = float(os.getenv("PARCELS_LLM_TIMEOUT_S", "45") or "45")

_SCHEMA_HINT = """
Return JSON only with this shape:
{
  "parcels": [
    {
      "x": 0.0-1.0,
      "y": 0.0-1.0,
      "width": 0.0-1.0,
      "height": 0.0-1.0,
      "confidence": 0.0-1.0 or null
    }
  ]
}
Rules:
- Coordinates are normalized 0–1 relative to the full image, origin at top-left.
- Each box should tightly cover one agricultural field / plot parcel.
- Prefer distinct non-overlapping boxes. Skip roads, buildings, water, and sky.
- If unsure, return fewer boxes rather than inventing parcels.
- width and height must be > 0.02.
"""

# Demo-friendly Somchai boxes when GEMINI_API_KEY is missing (matches
# shared/mock/demo-farm-onboarding.json + Home DEMO_FARM_PARCELS — FairPrice 7 crops).
_FALLBACK_BOXES: list[tuple[float, float, float, float]] = [
    (0.05, 0.08, 0.28, 0.28),  # plot-rice-1
    (0.36, 0.08, 0.28, 0.28),  # plot-cassava-1
    (0.68, 0.08, 0.27, 0.28),  # plot-maize-1
    (0.05, 0.42, 0.28, 0.26),  # plot-sugarcane-1
    (0.36, 0.42, 0.28, 0.26),  # plot-rubber-1
    (0.68, 0.42, 0.27, 0.26),  # plot-oil-palm-1
    (0.36, 0.72, 0.28, 0.22),  # plot-pineapple-1
]


def _fallback(
    *,
    reason_th: str,
    reason_en: str,
    use_template: bool = True,
) -> DetectParcelsResponse:
    parcels: list[DetectedParcel] = []
    if use_template:
        for x, y, w, h in _FALLBACK_BOXES:
            parcels.append(
                DetectedParcel(
                    id=str(uuid.uuid4()),
                    box=ParcelBoxNorm(x=x, y=y, width=w, height=h),
                    confidence=None,
                )
            )
    return DetectParcelsResponse(
        parcels=parcels,
        source="fallback",
        disclaimer_th=(
            "กรอบแปลงจากเทมเพลต — ปรับ/ลบได้ และติดป้ายพืชเอง "
            + reason_th
        ),
        disclaimer_en=(
            "Template field boxes — adjust/delete and label crops yourself. "
            + reason_en
        ),
    )


def _parse_json_blob(text: str) -> dict[str, Any]:
    raw = (text or "").strip()
    if not raw:
        return {}
    fenced = re.search(r"```(?:json)?\s*([\s\S]*?)```", raw)
    if fenced:
        raw = fenced.group(1).strip()
    try:
        data = json.loads(raw)
        return data if isinstance(data, dict) else {}
    except json.JSONDecodeError:
        start = raw.find("{")
        end = raw.rfind("}")
        if start >= 0 and end > start:
            try:
                data = json.loads(raw[start : end + 1])
                return data if isinstance(data, dict) else {}
            except json.JSONDecodeError:
                return {}
        return {}


def _clamp01(value: float) -> float:
    return max(0.0, min(1.0, value))


def _as_float(value: Any) -> float | None:
    if value is None or value == "":
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _normalize_parcels(payload: dict[str, Any]) -> list[DetectedParcel]:
    rows = payload.get("parcels")
    if not isinstance(rows, list):
        return []
    out: list[DetectedParcel] = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        # Accept either flat {x,y,width,height} or nested {box:{...}}
        box_src = row.get("box") if isinstance(row.get("box"), dict) else row
        x = _as_float(box_src.get("x"))
        y = _as_float(box_src.get("y"))
        w = _as_float(box_src.get("width") if "width" in box_src else box_src.get("w"))
        h = _as_float(
            box_src.get("height") if "height" in box_src else box_src.get("h")
        )
        if x is None or y is None or w is None or h is None:
            continue
        x = _clamp01(x)
        y = _clamp01(y)
        w = _clamp01(w)
        h = _clamp01(h)
        # Reject tiny / inverted / out-of-frame boxes.
        if w < 0.02 or h < 0.02:
            continue
        if x + w > 1.02:
            w = max(0.02, 1.0 - x)
        if y + h > 1.02:
            h = max(0.02, 1.0 - y)
        conf = _as_float(row.get("confidence"))
        if conf is not None:
            conf = _clamp01(conf)
        out.append(
            DetectedParcel(
                id=str(uuid.uuid4()),
                box=ParcelBoxNorm(x=x, y=y, width=w, height=h),
                confidence=conf,
            )
        )
    return out


def detect_from_image(
    image_bytes: bytes,
    *,
    mime_type: str = "image/jpeg",
) -> DetectParcelsResponse:
    """Run Gemini vision to propose field bounding boxes on a satellite photo."""
    if not image_bytes:
        return _fallback(
            reason_th="ไม่มีรูปที่อัปโหลด",
            reason_en="No image was uploaded.",
        )

    if not llm.gemini_configured():
        logger.info("parcel_detect: GEMINI_API_KEY missing — template fallback")
        return _fallback(
            reason_th="ยังไม่ได้ตั้ง GEMINI_API_KEY — ใช้กรอบตัวอย่าง",
            reason_en="GEMINI_API_KEY is not set — using sample boxes.",
        )

    prompt = (
        "You are helping a Thai smallholder farmer mark fields on a satellite "
        "or overhead farm screenshot. Detect distinct agricultural field parcels "
        "and return normalized bounding boxes.\n"
        + _SCHEMA_HINT
    )

    try:
        text = llm.complete_vision(
            prompt,
            image_bytes=image_bytes,
            mime_type=mime_type,
            json_schema={"type": "object"},
            timeout=DETECT_TIMEOUT_S,
            raise_on_error=True,
        )
        parsed = _parse_json_blob(text)
        parcels = _normalize_parcels(parsed)
        if not parcels:
            logger.warning("parcel_detect: model returned no usable boxes")
            return _fallback(
                reason_th="โมเดลไม่พบแปลงชัดเจน — ใช้กรอบตัวอย่าง ปรับได้",
                reason_en="Model found no clear fields — sample boxes; adjust as needed.",
            )
        return DetectParcelsResponse(
            parcels=parcels,
            source="gemini",
            disclaimer_th=(
                "กรอบจาก AI — ตรวจปรับ/ลบได้ และเลือกชนิดพืชเอง "
                "ยังไม่ใช่ขอบเขตที่ดินอย่างเป็นทางการ"
            ),
            disclaimer_en=(
                "AI-proposed boxes — adjust/delete and label crops yourself. "
                "Not an official land boundary."
            ),
        )
    except llm.LlmTimeoutError:
        logger.warning("parcel_detect timed out")
        return _fallback(
            reason_th="การตรวจแปลงหมดเวลา — ใช้กรอบตัวอย่าง",
            reason_en="Detection timed out — using sample boxes.",
        )
    except llm.LlmError:
        logger.exception("parcel_detect failed")
        return _fallback(
            reason_th="ตรวจแปลงไม่สำเร็จ — ใช้กรอบตัวอย่าง",
            reason_en="Detection failed — using sample boxes.",
        )
