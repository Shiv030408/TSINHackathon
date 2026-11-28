"""Extract financial fields from farm record photos via Gemini vision.

Unverified extractions values are never treated as fact — callers must set
`verified=false` until the farmer confirms or corrects them.
"""

from __future__ import annotations

import json
import logging
import math
import re
import uuid
from typing import Any

from app import llm
from app.mock_loader import load_mock
from app.models import (
    ExtractedRecordItem,
    ExtractRecordsResponse,
    FinancialHistorySummary,
)

logger = logging.getLogger(__name__)

EXTRACT_TIMEOUT_S = float(
    __import__("os").getenv("RECORDS_LLM_TIMEOUT_S", "45") or "45"
)

_SCHEMA_HINT = """
Return JSON only with this shape:
{
  "records": [
    {
      "kind": "sale" | "buyer_offer" | "expense" | "loan",
      "date": "YYYY-MM-DD or null",
      "crop": "string or null",
      "quantity_kg": number or null,
      "price_thb_per_kg": number or null,
      "amount_thb": integer THB or null,
      "counterparty": "string or null",
      "repayment_terms": "string or null",
      "debt_thb": integer THB or null,
      "notes": "string or null"
    }
  ]
}
Rules: money integers in THB; weight in kg; dates YYYY-MM-DD.
If a field is unclear, use null. Prefer multiple records when the image shows several line items.
"""


def _demo_fixture_records() -> list[ExtractedRecordItem]:
    """Somchai demo records from shared/mock/demo-farm-onboarding.json."""
    try:
        data = load_mock("demo-farm-onboarding.json")
    except OSError:
        return []
    rows = data.get("records") if isinstance(data, dict) else None
    if not isinstance(rows, list):
        return []
    out: list[ExtractedRecordItem] = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        kind = _coerce_kind(row.get("kind"))
        if not kind:
            continue
        out.append(
            ExtractedRecordItem(
                id=str(row.get("id") or uuid.uuid4()),
                kind=kind,  # type: ignore[arg-type]
                date=row.get("date") if isinstance(row.get("date"), str) else None,
                crop=row.get("crop") if isinstance(row.get("crop"), str) else None,
                quantity_kg=_as_float(row.get("quantity_kg")),
                price_thb_per_kg=_as_float(row.get("price_thb_per_kg")),
                amount_thb=_as_int(row.get("amount_thb")),
                counterparty=(
                    row.get("counterparty")
                    if isinstance(row.get("counterparty"), str)
                    else None
                ),
                repayment_terms=(
                    row.get("repayment_terms")
                    if isinstance(row.get("repayment_terms"), str)
                    else None
                ),
                debt_thb=_as_int(row.get("debt_thb")),
                notes=row.get("notes") if isinstance(row.get("notes"), str) else None,
                verified=False,
                source_image="demo-fixture",
            )
        )
    return out


def _fallback_empty(*, source: str, reason_th: str, reason_en: str) -> ExtractRecordsResponse:
    """Prefer Somchai demo fixture so offline demos still show financial history."""
    records = _demo_fixture_records()
    history = organise_history(records) if records else _empty_history()
    try:
        demo = load_mock("demo-farm-onboarding.json")
        disc_th = (
            demo.get("extract_disclaimer_th")
            if isinstance(demo, dict)
            else None
        )
        disc_en = (
            demo.get("extract_disclaimer_en")
            if isinstance(demo, dict)
            else None
        )
    except OSError:
        disc_th = disc_en = None
    return ExtractRecordsResponse(
        records=records,
        history=history,
        source=source,  # type: ignore[arg-type]
        verified=False,
        disclaimer_th=(
            (disc_th if isinstance(disc_th, str) else None)
            or (
                "ยังไม่ได้ยืนยัน — อย่าใช้ตัวเลขนี้เป็นข้อเท็จจริงจนกว่าคุณจะตรวจและยืนยัน "
                + reason_th
            )
        ),
        disclaimer_en=(
            (disc_en if isinstance(disc_en, str) else None)
            or (
                "Unverified — do not treat these numbers as fact until you confirm. "
                + reason_en
            )
        ),
    )


def _empty_history() -> FinancialHistorySummary:
    return FinancialHistorySummary(
        total_sales_thb=0,
        total_expenses_thb=0,
        total_debt_thb=0,
        sale_count=0,
        expense_count=0,
        loan_count=0,
        offer_count=0,
    )


def organise_history(records: list[ExtractedRecordItem]) -> FinancialHistorySummary:
    """Roll extracted (possibly unverified) items into a digital financial summary."""
    sales = 0
    expenses = 0
    debt = 0
    sale_n = expense_n = loan_n = offer_n = 0
    for r in records:
        if r.kind == "sale":
            sale_n += 1
            if r.amount_thb is not None:
                sales += int(r.amount_thb)
            elif (
                r.quantity_kg is not None
                and r.price_thb_per_kg is not None
            ):
                value = r.quantity_kg * r.price_thb_per_kg
                if math.isfinite(value):  # 1e308 kg x price overflows to inf
                    sales += int(round(value))
        elif r.kind == "expense":
            expense_n += 1
            if r.amount_thb is not None:
                expenses += int(r.amount_thb)
        elif r.kind == "loan":
            loan_n += 1
            if r.debt_thb is not None:
                debt += int(r.debt_thb)
            elif r.amount_thb is not None:
                debt += int(r.amount_thb)
        elif r.kind == "buyer_offer":
            offer_n += 1
    return FinancialHistorySummary(
        total_sales_thb=sales,
        total_expenses_thb=expenses,
        total_debt_thb=debt,
        sale_count=sale_n,
        expense_count=expense_n,
        loan_count=loan_n,
        offer_count=offer_n,
    )


def _parse_json_blob(text: str) -> dict[str, Any]:
    raw = (text or "").strip()
    if not raw:
        return {}
    # Strip common markdown fences from vision models.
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


_KIND_ALIASES = {
    "sale": "sale",
    "sales": "sale",
    "receipt": "sale",
    "income": "sale",
    "buyer_offer": "buyer_offer",
    "offer": "buyer_offer",
    "buyer": "buyer_offer",
    "expense": "expense",
    "expenses": "expense",
    "cost": "expense",
    "loan": "loan",
    "debt": "loan",
    "credit": "loan",
}


def _coerce_kind(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    key = value.strip().lower().replace(" ", "_").replace("-", "_")
    return _KIND_ALIASES.get(key)


def _as_int(value: Any) -> int | None:
    f = _as_float(value)
    return None if f is None else int(round(f))


def _as_float(value: Any) -> float | None:
    """A finite float, or None (NaN / inf from a photo read would crash sums)."""
    if value is None or value == "":
        return None
    try:
        f = float(value)
    except (TypeError, ValueError):
        return None
    return f if math.isfinite(f) else None


def _normalize_records(
    payload: dict[str, Any],
    *,
    source_label: str | None,
) -> list[ExtractedRecordItem]:
    rows = payload.get("records")
    if not isinstance(rows, list):
        return []
    out: list[ExtractedRecordItem] = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        kind = _coerce_kind(row.get("kind"))
        if not kind:
            continue
        out.append(
            ExtractedRecordItem(
                id=str(uuid.uuid4()),
                kind=kind,  # type: ignore[arg-type]
                date=row.get("date") if isinstance(row.get("date"), str) else None,
                crop=row.get("crop") if isinstance(row.get("crop"), str) else None,
                quantity_kg=_as_float(row.get("quantity_kg")),
                price_thb_per_kg=_as_float(row.get("price_thb_per_kg")),
                amount_thb=_as_int(row.get("amount_thb")),
                counterparty=(
                    row.get("counterparty")
                    if isinstance(row.get("counterparty"), str)
                    else None
                ),
                repayment_terms=(
                    row.get("repayment_terms")
                    if isinstance(row.get("repayment_terms"), str)
                    else None
                ),
                debt_thb=_as_int(row.get("debt_thb")),
                notes=row.get("notes") if isinstance(row.get("notes"), str) else None,
                verified=False,
                source_image=source_label,
            )
        )
    return out


def extract_from_images(
    images: list[tuple[bytes, str]],
    *,
    hint: str | None = None,
) -> ExtractRecordsResponse:
    """Run Gemini vision over one or more record photos.

    Always returns verified=False. Without GEMINI_API_KEY, returns an empty
    template fallback so the UI can still let the farmer enter/correct data.
    """
    if not images:
        return _fallback_empty(
            source="fallback",
            reason_th="ไม่มีรูปที่อัปโหลด",
            reason_en="No images were uploaded.",
        )

    if not llm.gemini_configured():
        logger.info("records_extract: GEMINI_API_KEY missing — template fallback")
        return _fallback_empty(
            source="fallback",
            reason_th="ยังไม่ได้ตั้ง GEMINI_API_KEY — กรอกเองหรือตั้งคีย์แล้วลองใหม่",
            reason_en="GEMINI_API_KEY is not set — enter values manually or configure the key.",
        )

    prompt = (
        "You are helping a Thai smallholder farmer digitize paper records. "
        "Extract sales receipts, buyer offers, expense receipts, and loans "
        "from the attached image(s).\n"
        + _SCHEMA_HINT
    )
    if hint and hint.strip():
        prompt += f"\nFarmer hint: {hint.strip()}"

    all_records: list[ExtractedRecordItem] = []
    used_llm = False
    for idx, (data, mime) in enumerate(images):
        label = f"image_{idx + 1}"
        try:
            text = llm.complete_vision(
                prompt,
                image_bytes=data,
                mime_type=mime,
                json_schema={"type": "object"},
                timeout=EXTRACT_TIMEOUT_S,
                raise_on_error=True,
            )
            used_llm = True
            parsed = _parse_json_blob(text)
            all_records.extend(_normalize_records(parsed, source_label=label))
        except llm.LlmTimeoutError:
            logger.warning("records_extract timeout on %s", label)
            if not all_records:
                return _fallback_empty(
                    source="fallback",
                    reason_th="การอ่านรูปหมดเวลา — กรอกเองได้",
                    reason_en="Vision timed out — you can enter values manually.",
                )
        except llm.LlmError:
            logger.exception("records_extract failed on %s", label)
            if not all_records:
                return _fallback_empty(
                    source="fallback",
                    reason_th="อ่านรูปไม่สำเร็จ — กรอกเองได้",
                    reason_en="Could not read the image — enter values manually.",
                )

    history = organise_history(all_records)
    source = "gemini" if used_llm else "fallback"
    return ExtractRecordsResponse(
        records=all_records,
        history=history,
        source=source,  # type: ignore[arg-type]
        verified=False,
        disclaimer_th=(
            "ผลลัพธ์จาก AI ยังไม่ผ่านการยืนยัน "
            "กรุณาตรวจแก้ก่อนใช้เป็นข้อมูลจริง"
        ),
        disclaimer_en=(
            "AI extraction is unverified — review and correct before treating as fact."
        ),
    )
