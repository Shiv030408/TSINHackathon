"""T4 — FairPrice compare router.

Loads buyers from data.py, runs the T4.1 engine (app.services.fairprice) and
fills ``summary_th`` with one short Thai LLM sentence (template fallback).
English for lang=en: ``buyer_name_en`` comes from the seed row's ``name_en``
(else a local id→name map) and ``summary_en`` from a deterministic template
(no second LLM call, numbers stay exact).
Until the engine module exists, the endpoint keeps returning the mock JSON.
"""

from __future__ import annotations

import importlib
import re
from concurrent.futures import ThreadPoolExecutor
from typing import Any

from fastapi import APIRouter, HTTPException

from app import data, llm
from app.mock_loader import load_mock
from app.models import FairPriceRequest, FairPriceResult, OfferBreakdown

router = APIRouter(tags=["fairprice"])

ENGINE_MODULE = "app.services.fairprice"
NO_BUYERS = "NO_BUYERS_FOR_CROP"
SUMMARY_TIMEOUT_S = 8.0
SUMMARY_MAX_CHARS = 300

# Module-level pool so a slow LLM call never blocks the response: on timeout we
# return the template and let the worker finish (llm.py has its own 8 s timeout).
_summary_pool = ThreadPoolExecutor(max_workers=4, thread_name_prefix="fairprice-summary")

# English buyer names (same as shared/mock/fairprice.json). Used only when the
# seed buyer row has no ``name_en``; unknown ids stay None (UI falls back to Thai).
BUYER_NAMES_EN: dict[str, str] = {
    "buyer-coop-ubon": "Ubon Agricultural Coop",
    "buyer-middle-local": "Ban Don middleman",
    "buyer-mill-bangkok": "Bangkok Charoen Mill",
    "buyer-mill-korat": "Korat Thong Mill",
}

_SUMMARY_SYSTEM = (
    "คุณเป็นผู้ช่วยที่พูดกับเกษตรกรไทย ตอบเป็นภาษาไทยแบบภาษาพูดที่เข้าใจง่าย "
    "ไม่เกิน 2 ประโยคสั้นๆ ใช้เฉพาะตัวเลขที่ได้รับเท่านั้น ห้ามแต่งหรือคำนวณตัวเลขใหม่ "
    "ตอบเฉพาะข้อความสรุป ไม่ต้องมีหัวข้อหรือเครื่องหมายคำพูด"
)


def _load_engine() -> Any | None:
    try:
        return importlib.import_module(ENGINE_MODULE)
    except ImportError:
        return None


def template_summary(
    best_name: str,
    best_net: int,
    headline_name: str,
    extra_vs_highest_headline: int,
) -> str:
    """Deterministic Thai summary used when the LLM is unavailable."""
    if extra_vs_highest_headline > 0:
        return (
            f"เลือก{best_name} ได้เงินสุทธิ ฿{int(best_net):,} "
            f"มากกว่าขายให้{headline_name}ที่ให้ราคาต่อกิโลสูงสุด "
            f"฿{int(extra_vs_highest_headline):,} "
            "เพราะหักค่าขนส่ง ค่าธรรมเนียม และรอเงินน้อยกว่า"
        )
    return f"{best_name} ให้ราคาสูงสุดและได้เงินสุทธิมากที่สุด ฿{int(best_net):,}"


def template_summary_en(
    best_name_en: str,
    best_net: int,
    headline_name_en: str,
    extra_vs_highest_headline: int,
) -> str:
    """Deterministic English summary (mirrors ``template_summary``)."""
    if extra_vs_highest_headline > 0:
        return (
            f"Sell to {best_name_en} for ฿{int(best_net):,} net — "
            f"฿{int(extra_vs_highest_headline):,} more than {headline_name_en}, "
            "which has the highest price per kg, because transport, fees and "
            "payment wait cost less."
        )
    return f"{best_name_en} offers the highest price and the best net: ฿{int(best_net):,}."


def _name_en(offer: OfferBreakdown) -> str:
    return offer.buyer_name_en or offer.buyer_name


def _fill_buyer_names_en(result: FairPriceResult, buyers: list[dict[str, Any]]) -> None:
    seed_names = {b.get("id"): b.get("name_en") for b in buyers}
    for offer in result.offers:
        if offer.buyer_name_en:
            continue
        offer.buyer_name_en = seed_names.get(offer.buyer_id) or BUYER_NAMES_EN.get(
            offer.buyer_id
        )


def _build_summary_en(result: FairPriceResult) -> str:
    best, headline = _best_and_headline(result)
    return template_summary_en(
        _name_en(best),
        best.net_thb,
        _name_en(headline),
        result.extra_vs_highest_headline_thb,
    )


def _best_and_headline(result: FairPriceResult) -> tuple[OfferBreakdown, OfferBreakdown]:
    offers = result.offers
    best = next((o for o in offers if o.buyer_id == result.best_buyer_id), offers[0])
    headline = max(offers, key=lambda o: o.offer_thb_per_kg)
    return best, headline


def _summary_prompt(
    result: FairPriceResult, best: OfferBreakdown, headline: OfferBreakdown, quantity_kg: float
) -> str:
    extra = result.extra_vs_highest_headline_thb
    lines = [
        f"ปริมาณที่จะขาย: {quantity_kg:,.0f} กิโลกรัม",
        f"ผู้ซื้อที่ได้เงินสุทธิมากที่สุด: {best.buyer_name} "
        f"ได้เงินสุทธิ ฿{best.net_thb:,} รอเงิน {best.days_to_payment} วัน",
        f"ผู้ซื้อที่ให้ราคาต่อกิโลสูงสุด: {headline.buyer_name} "
        f"ได้เงินสุทธิ ฿{headline.net_thb:,} รอเงิน {headline.days_to_payment} วัน",
    ]
    if extra > 0:
        lines.append(f"ขายให้ {best.buyer_name} ได้เงินมากกว่า ฿{extra:,}")
        ask = (
            "อธิบายให้เกษตรกรฟังว่าควรขายให้ใคร และทำไมราคาต่อกิโลสูงสุดไม่ใช่ข้อเสนอที่ดีที่สุด"
        )
    else:
        ask = "บอกเกษตรกรว่าผู้ซื้อรายนี้ให้ทั้งราคาสูงสุดและเงินสุทธิมากที่สุด"
    return "\n".join(lines) + f"\n\n{ask} ใช้เฉพาะตัวเลขข้างบน ห้ามแต่งตัวเลขขึ้นมาเอง"


_NUMBER_RE = re.compile(r"\d[\d,]*(?:\.\d+)?")


def _numbers_ok(text: str, allowed: set[float]) -> bool:
    """Reject LLM text that mentions a number we did not give it."""
    for match in _NUMBER_RE.findall(text):
        try:
            value = float(match.replace(",", "").rstrip("."))
        except ValueError:
            return False
        if value not in allowed:
            return False
    return True


def _clean_llm_text(raw: Any) -> str:
    if not isinstance(raw, str):
        return ""
    return raw.strip().strip('"“”\'').strip()


def _build_summary(result: FairPriceResult, quantity_kg: float) -> str:
    best, headline = _best_and_headline(result)
    extra = result.extra_vs_highest_headline_thb
    fallback = template_summary(best.buyer_name, best.net_thb, headline.buyer_name, extra)

    prompt = _summary_prompt(result, best, headline, quantity_kg)
    try:
        future = _summary_pool.submit(llm.complete, prompt, system=_SUMMARY_SYSTEM)
        text = _clean_llm_text(future.result(timeout=SUMMARY_TIMEOUT_S))
    except Exception:  # timeout, provider error, anything else
        return fallback

    if not text or len(text) > SUMMARY_MAX_CHARS:
        return fallback
    allowed = {
        float(best.net_thb),
        float(headline.net_thb),
        float(extra),
        float(best.days_to_payment),
        float(headline.days_to_payment),
        float(quantity_kg),
        float(round(quantity_kg)),
    }
    if not _numbers_ok(text, allowed):
        return fallback
    return text


def _mock_result() -> FairPriceResult:
    result = FairPriceResult.model_validate(load_mock("fairprice.json"))
    if not result.summary_th.strip() and result.offers:
        best, headline = _best_and_headline(result)
        result.summary_th = template_summary(
            best.buyer_name,
            best.net_thb,
            headline.buyer_name,
            result.extra_vs_highest_headline_thb,
        )
    if not (result.summary_en or "").strip() and result.offers:
        result.summary_en = _build_summary_en(result)
    return result


@router.post("/fairprice/compare", response_model=FairPriceResult)
def compare(body: FairPriceRequest) -> FairPriceResult:
    buyers = data.get_buyers(body.crop)
    if body.buyer_ids is not None:
        wanted = set(body.buyer_ids)
        buyers = [b for b in buyers if b.get("id") in wanted]

    engine = _load_engine()
    if engine is None:
        return _mock_result()

    if not buyers:
        raise HTTPException(status_code=404, detail=NO_BUYERS)

    inp = engine.CompareInput(
        crop=body.crop,
        quantity_kg=body.quantity_kg,
        buyers=[engine.Buyer.model_validate(b) for b in buyers],
        transport_cost_per_km_thb=body.transport_cost_per_km_thb,
        truck_capacity_kg=body.truck_capacity_kg,
    )
    try:
        raw = engine.compare_offers(inp)
    except ValueError as exc:
        if str(exc) == NO_BUYERS:
            raise HTTPException(status_code=404, detail=NO_BUYERS) from exc
        raise

    payload = raw.model_dump() if hasattr(raw, "model_dump") else raw
    result = FairPriceResult.model_validate(payload)
    if not result.offers:
        raise HTTPException(status_code=404, detail=NO_BUYERS)
    _fill_buyer_names_en(result, buyers)
    result.summary_en = _build_summary_en(result)
    result.summary_th = _build_summary(result, body.quantity_kg)
    return result
