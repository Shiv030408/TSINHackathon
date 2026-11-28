"""Rank crop-buyer offers by net proceeds after deductions, transport and delay cost."""

from __future__ import annotations

from decimal import Decimal, ROUND_CEILING, ROUND_HALF_UP
from typing import Literal

from pydantic import BaseModel, Field


class Buyer(BaseModel):
    id: str
    name: str
    type: Literal["mill", "middleman", "cooperative"]
    crop: str
    distance_km: float = Field(ge=0, allow_inf_nan=False)
    offer_thb_per_kg: float = Field(gt=0, allow_inf_nan=False)
    commission_pct: float = Field(ge=0, le=100, allow_inf_nan=False)
    fixed_fees_thb: float = Field(ge=0, allow_inf_nan=False)
    quality_deduction_pct: float = Field(ge=0, le=100, allow_inf_nan=False)
    days_to_payment: int = Field(ge=0)


class CompareInput(BaseModel):
    crop: str
    quantity_kg: float = Field(gt=0, allow_inf_nan=False)
    buyers: list[Buyer]
    transport_cost_per_km_thb: float = Field(default=12.0, ge=0, allow_inf_nan=False)
    truck_capacity_kg: float = Field(default=5000.0, gt=0, allow_inf_nan=False)
    round_trip: bool = True
    monthly_interest_rate_pct: float = Field(default=1.5, ge=0, allow_inf_nan=False)


class OfferBreakdown(BaseModel):
    buyer_id: str
    buyer_name: str
    offer_thb_per_kg: float
    gross_thb: int
    transport_thb: int
    commission_thb: int
    fixed_fees_thb: int
    quality_deduction_thb: int
    payment_delay_cost_thb: int
    net_thb: int
    net_thb_per_kg: float
    days_to_payment: int
    rank: int
    reason_codes: list[str]


class FairPriceResult(BaseModel):
    best_buyer_id: str
    offers: list[OfferBreakdown]
    extra_vs_worst_thb: int
    extra_vs_highest_headline_thb: int
    summary_th: str = ""


_ONE = Decimal("1")
_CENT = Decimal("0.01")


def _decimal(value: float | int) -> Decimal:
    """Convert a validated number without importing binary float error."""
    return Decimal(str(value))


def _round_money(value: Decimal) -> int:
    return int(value.quantize(_ONE, rounding=ROUND_HALF_UP))


def compare_offers(inp: CompareInput) -> FairPriceResult:
    """Calculate unrounded net proceeds, rank offers, then round money for output."""
    buyers = [buyer for buyer in inp.buyers if buyer.crop == inp.crop]
    if not buyers:
        raise ValueError("NO_BUYERS_FOR_CROP")

    quantity = _decimal(inp.quantity_kg)
    capacity = _decimal(inp.truck_capacity_kg)
    transport_rate = _decimal(inp.transport_cost_per_km_thb)
    interest_rate = _decimal(inp.monthly_interest_rate_pct) / Decimal("100")
    trips = int((quantity / capacity).to_integral_value(rounding=ROUND_CEILING))
    trip_multiplier = Decimal("2") if inp.round_trip else Decimal("1")

    # Keep exact intermediate values for ranking and comparisons. Rounding is
    # applied only when serializing the output fields below.
    calculated: list[tuple[Buyer, Decimal, Decimal, Decimal, Decimal, Decimal, Decimal, Decimal]] = []
    for buyer in buyers:
        offer = _decimal(buyer.offer_thb_per_kg)
        gross = offer * quantity
        quality = gross * _decimal(buyer.quality_deduction_pct) / Decimal("100")
        commission = (gross - quality) * _decimal(buyer.commission_pct) / Decimal("100")
        transport = (
            Decimal(trips)
            * _decimal(buyer.distance_km)
            * transport_rate
            * trip_multiplier
        )
        after_percentage_deductions = gross - quality - commission
        delay_cost = (
            after_percentage_deductions
            * interest_rate
            * _decimal(buyer.days_to_payment)
            / Decimal("30")
        )
        fixed_fees = _decimal(buyer.fixed_fees_thb)
        net = gross - quality - commission - fixed_fees - transport - delay_cost
        calculated.append(
            (buyer, gross, transport, commission, fixed_fees, quality, delay_cost, net)
        )

    ranked = sorted(
        calculated,
        key=lambda row: (
            -row[7],
            row[0].days_to_payment,
            _decimal(row[0].distance_km),
            row[0].id,
        ),
    )
    highest_headline = max(_decimal(row[0].offer_thb_per_kg) for row in calculated)
    best_is_highest_headline = (
        _decimal(ranked[0][0].offer_thb_per_kg) == highest_headline
    )
    best_net = ranked[0][7]
    worst_net = ranked[-1][7]
    headline_nets = [
        row[7]
        for row in calculated
        if _decimal(row[0].offer_thb_per_kg) == highest_headline
    ]
    extra_vs_headline = (
        Decimal("0")
        if best_is_highest_headline
        else best_net - max(headline_nets)
    )

    offers: list[OfferBreakdown] = []
    for rank, (buyer, gross, transport, commission, fixed_fees, quality, delay_cost, net) in enumerate(ranked, start=1):
        reason_codes: list[str] = []
        if rank == 1:
            reason_codes.append("HIGHEST_NET")
        if _decimal(buyer.offer_thb_per_kg) == highest_headline:
            reason_codes.append("HIGHEST_HEADLINE_PRICE")
        if _decimal(buyer.distance_km) > Decimal("50"):
            reason_codes.append("FAR_DISTANCE")
        if buyer.days_to_payment > 14:
            reason_codes.append("SLOW_PAYMENT")
        if commission + fixed_fees + quality > gross * Decimal("0.05"):
            reason_codes.append("HIGH_FEES")
        if net < 0:
            reason_codes.append("NET_NEGATIVE")

        net_per_kg = (net / quantity).quantize(_CENT, rounding=ROUND_HALF_UP)
        offers.append(
            OfferBreakdown(
                buyer_id=buyer.id,
                buyer_name=buyer.name,
                offer_thb_per_kg=buyer.offer_thb_per_kg,
                gross_thb=_round_money(gross),
                transport_thb=_round_money(transport),
                commission_thb=_round_money(commission),
                fixed_fees_thb=_round_money(fixed_fees),
                quality_deduction_thb=_round_money(quality),
                payment_delay_cost_thb=_round_money(delay_cost),
                net_thb=_round_money(net),
                net_thb_per_kg=float(net_per_kg),
                days_to_payment=buyer.days_to_payment,
                rank=rank,
                reason_codes=reason_codes,
            )
        )

    return FairPriceResult(
        best_buyer_id=ranked[0][0].id,
        offers=offers,
        extra_vs_worst_thb=_round_money(best_net - worst_net),
        extra_vs_highest_headline_thb=_round_money(extra_vs_headline),
    )


class AnalyseOfferInput(BaseModel):
    """Single buyer-offer the farmer was quoted (manual or photo-confirmed)."""

    crop: str
    quantity_kg: float = Field(gt=0, allow_inf_nan=False)
    offer_thb_per_kg: float = Field(gt=0, allow_inf_nan=False)
    # Either enter total transport_thb, or distance (+ rate/capacity) to estimate it.
    transport_thb: float | None = Field(default=None, ge=0, allow_inf_nan=False)
    distance_km: float = Field(default=0.0, ge=0, allow_inf_nan=False)
    transport_cost_per_km_thb: float = Field(default=12.0, ge=0, allow_inf_nan=False)
    truck_capacity_kg: float = Field(default=5000.0, gt=0, allow_inf_nan=False)
    round_trip: bool = True
    commission_pct: float = Field(default=0.0, ge=0, le=100, allow_inf_nan=False)
    fixed_fees_thb: float = Field(default=0.0, ge=0, allow_inf_nan=False)
    quality_deduction_pct: float = Field(default=0.0, ge=0, le=100, allow_inf_nan=False)
    days_to_payment: int = Field(default=0, ge=0)
    monthly_interest_rate_pct: float = Field(default=1.5, ge=0, allow_inf_nan=False)
    grade_label: str | None = None
    payment_terms: str | None = None


class AnalyseOfferResult(BaseModel):
    crop: str
    quantity_kg: float
    offer_thb_per_kg: float
    gross_thb: int
    transport_thb: int
    commission_thb: int
    fixed_fees_thb: int
    quality_deduction_thb: int
    payment_delay_cost_thb: int
    net_thb: int
    net_thb_per_kg: float
    days_to_payment: int
    grade_label: str | None = None
    payment_terms: str | None = None
    # Comparable NABC published reference (None if no real data for this crop).
    reference_thb_per_kg: float | None = None
    reference_date: str | None = None
    reference_source: str | None = None
    reference_low_thb_per_kg: float | None = None
    reference_high_thb_per_kg: float | None = None
    vs_reference_thb_per_kg: float | None = None  # offer - reference (sticker)
    vs_reference_net_thb_per_kg: float | None = None  # net/kg - reference
    disclaimer_th: str = (
        "ราคาอ้างอิงจาก NABC ไม่ใช่การรับประกันข้อเสนอจากผู้ซื้อรายใด "
        "ใช้ประกอบการตัดสินใจเท่านั้น"
    )
    disclaimer_en: str = (
        "NABC reference prices are not a guaranteed buyer offer — "
        "use them to inform your decision only."
    )
    explanation_th: str = ""
    explanation_en: str = ""


def _estimate_transport(
    quantity_kg: Decimal,
    distance_km: Decimal,
    rate: Decimal,
    capacity: Decimal,
    round_trip: bool,
) -> Decimal:
    trips = int((quantity_kg / capacity).to_integral_value(rounding=ROUND_CEILING))
    mult = Decimal("2") if round_trip else Decimal("1")
    return Decimal(trips) * distance_km * rate * mult


def analyse_offer(
    inp: AnalyseOfferInput,
    *,
    reference_thb_per_kg: float | None = None,
    reference_date: str | None = None,
    reference_source: str | None = None,
    reference_low_thb_per_kg: float | None = None,
    reference_high_thb_per_kg: float | None = None,
) -> AnalyseOfferResult:
    """Deterministic single-offer net calc (LLM must not do this arithmetic)."""
    quantity = _decimal(inp.quantity_kg)
    offer = _decimal(inp.offer_thb_per_kg)
    gross = offer * quantity
    quality = gross * _decimal(inp.quality_deduction_pct) / Decimal("100")
    commission = (gross - quality) * _decimal(inp.commission_pct) / Decimal("100")
    if inp.transport_thb is not None:
        transport = _decimal(inp.transport_thb)
    else:
        transport = _estimate_transport(
            quantity,
            _decimal(inp.distance_km),
            _decimal(inp.transport_cost_per_km_thb),
            _decimal(inp.truck_capacity_kg),
            inp.round_trip,
        )
    after = gross - quality - commission
    delay = (
        after
        * (_decimal(inp.monthly_interest_rate_pct) / Decimal("100"))
        * (_decimal(inp.days_to_payment) / Decimal("30"))
    )
    fixed = _decimal(inp.fixed_fees_thb)
    net = gross - quality - commission - fixed - transport - delay
    net_per_kg = (net / quantity).quantize(_CENT, rounding=ROUND_HALF_UP)

    vs_ref = None
    vs_ref_net = None
    if reference_thb_per_kg is not None:
        vs_ref = round(inp.offer_thb_per_kg - reference_thb_per_kg, 2)
        vs_ref_net = round(float(net_per_kg) - reference_thb_per_kg, 2)

    return AnalyseOfferResult(
        crop=inp.crop,
        quantity_kg=inp.quantity_kg,
        offer_thb_per_kg=inp.offer_thb_per_kg,
        gross_thb=_round_money(gross),
        transport_thb=_round_money(transport),
        commission_thb=_round_money(commission),
        fixed_fees_thb=_round_money(fixed),
        quality_deduction_thb=_round_money(quality),
        payment_delay_cost_thb=_round_money(delay),
        net_thb=_round_money(net),
        net_thb_per_kg=float(net_per_kg),
        days_to_payment=inp.days_to_payment,
        grade_label=inp.grade_label,
        payment_terms=inp.payment_terms,
        reference_thb_per_kg=reference_thb_per_kg,
        reference_date=reference_date,
        reference_source=reference_source,
        reference_low_thb_per_kg=reference_low_thb_per_kg,
        reference_high_thb_per_kg=reference_high_thb_per_kg,
        vs_reference_thb_per_kg=vs_ref,
        vs_reference_net_thb_per_kg=vs_ref_net,
    )


def template_analyse_explanation(result: AnalyseOfferResult) -> tuple[str, str]:
    """Deterministic TH/EN explanation when the LLM is unavailable."""
    net = result.net_thb
    net_kg = result.net_thb_per_kg
    th = (
        f"ข้อเสนอนี้ให้เงินสุทธิ ฿{net:,} หรือ ฿{net_kg:.2f}/กก. "
        f"หลังหักค่าขนส่ง ค่าธรรมเนียม และต้นทุนรอเงิน"
    )
    en = (
        f"This offer nets ฿{net:,} (฿{net_kg:.2f}/kg) after transport, "
        f"fees and payment-delay cost"
    )
    if result.reference_thb_per_kg is not None and result.vs_reference_net_thb_per_kg is not None:
        diff = result.vs_reference_net_thb_per_kg
        ref = result.reference_thb_per_kg
        if diff >= 0:
            th += f" สุทธิต่อกก. สูงกว่าราคาอ้างอิง NABC ฿{ref:.2f} อยู่ ฿{diff:.2f}"
            en += f"; net/kg is ฿{diff:.2f} above the NABC reference ฿{ref:.2f}"
        else:
            th += f" สุทธิต่อกก. ต่ำกว่าราคาอ้างอิง NABC ฿{ref:.2f} อยู่ ฿{abs(diff):.2f}"
            en += f"; net/kg is ฿{abs(diff):.2f} below the NABC reference ฿{ref:.2f}"
        th += f" (ข้อมูล {result.reference_date})"
        en += f" (as of {result.reference_date})"
    th += " — ราคาอ้างอิงไม่ใช่การรับประกันข้อเสนอ"
    en += " — reference ≠ guaranteed offer"
    return th, en
