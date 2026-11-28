"""Pydantic models mirroring shared/contracts.md."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

# Request limits: generous for any farm, but they keep products of quantities
# and prices finite (1e308 kg x a price overflowed to inf and crashed int()).
MAX_KG = 1e8            # 100,000 tonnes
MAX_THB_PER_KG = 1e4
MAX_THB = 1e10
MAX_KM = 5000.0
_FINITE = ConfigDict(allow_inf_nan=False)


class HealthResponse(BaseModel):
    ok: bool = True
    # True when OPENAI_API_KEY / GEMINI_API_KEY is set for the active provider (no secret).
    llm_configured: bool = False


class AgentStatusResponse(BaseModel):
    ok: bool = True
    llm_configured: bool = False
    provider: str = "openai"
    # Seconds used for agent chat/reply + Whisper (from AGENT_LLM_TIMEOUT_S).
    agent_llm_timeout_s: float = 32.0
    # True when ELEVENLABS_API_KEY is set (never the secret).
    tts_configured: bool = False


class AgentTtsRequest(BaseModel):
    text: str
    lang: Literal["en", "th"] = "th"


class AgentTtsResponse(BaseModel):
    """Base64 mp3 from ElevenLabs (or OpenAI fallback); empty when no TTS available."""

    audio_base64: str = ""
    content_type: str = "audio/mpeg"
    source: Literal["elevenlabs", "openai", "none"] = "none"


class FarmerSummary(BaseModel):
    id: str
    name: str
    name_en: str | None = None
    province: str
    household_size: int
    cash_on_hand_thb: int
    savings_thb: int
    debt_thb: int


class YieldRange(BaseModel):
    low: float
    expected: float
    high: float


class IncomeRange(BaseModel):
    low: int
    expected: int
    high: int


class HarvestPrediction(BaseModel):
    plot_id: str
    crop: str
    area_rai: float
    expected_harvest_date: str
    yield_kg: YieldRange
    forecast_price_thb_per_kg: float
    income_thb: IncomeRange
    explanation_th: str
    explanation_en: str | None = None


class HarvestIncomeRequest(BaseModel):
    model_config = _FINITE
    """Farmer-entered yield × price — never invents yield."""

    crop: str
    quantity_kg: float = Field(gt=0, le=MAX_KG)
    price_thb_per_kg: float | None = Field(default=None, gt=0, le=MAX_THB_PER_KG)
    # If price omitted, use latest NABC median when available.


class HarvestIncomeResponse(BaseModel):
    crop: str
    quantity_kg: float
    price_thb_per_kg: float
    income_thb: int
    price_source: str  # "farmer" | "nabc" 
    price_date: str | None = None
    reference_low_thb_per_kg: float | None = None
    reference_high_thb_per_kg: float | None = None
    disclaimer_th: str = (
        "คำนวณจากปริมาณและราคาที่คุณใส่ "
        "ราคาอ้างอิง NABC (ถ้ามี) ไม่ใช่การรับประกันรายได้"
    )
    disclaimer_en: str = (
        "Calculated from the quantity and price you entered. "
        "Any NABC reference price is not a guaranteed income."
    )


class AssetByType(BaseModel):
    type: Literal["land", "equipment", "livestock", "crop"]
    value_thb: int


class AssetItem(BaseModel):
    id: str
    name: str
    name_en: str | None = None
    type: str
    quantity: float
    value_thb: int
    note_th: str | None = None
    note_en: str | None = None


class AssetOverview(BaseModel):
    total_value_thb: int
    by_type: list[AssetByType]
    items: list[AssetItem]
    net_worth_thb: int


class UpcomingExpenseBrief(BaseModel):
    due_date: str
    label_th: str
    label_en: str
    amount_thb: int


class CashShortfallResponse(BaseModel):
    """Deterministic cash vs upcoming expenses / projected low balance."""

    cash_on_hand_thb: int
    savings_thb: int
    debt_thb: int
    liquid_thb: int
    next_expense: UpcomingExpenseBrief | None = None
    shortfall_vs_next_expense_thb: int  # max(0, next - liquid)
    lowest_balance_month: str | None = None
    lowest_balance_thb: int | None = None
    projected_shortfall_thb: int  # max(0, -lowest_balance) when negative
    suggested_monthly_saving_thb: int
    summary_th: str
    summary_en: str
    source_note_th: str = "คำนวณจากข้อมูลเกษตรกรและกระแสเงินสดในระบบ (ไม่ใช่ LLM)"
    source_note_en: str = "Calculated from stored farmer and cashflow data (not LLM)"


class FairPriceRequest(BaseModel):
    model_config = _FINITE
    crop: str
    quantity_kg: float = Field(gt=0, le=MAX_KG)
    # Same limits as the engine's CompareInput, so bad input is a 422, not a 500.
    transport_cost_per_km_thb: float = Field(default=12, ge=0, le=MAX_THB_PER_KG)
    truck_capacity_kg: float = Field(default=5000, gt=0, le=MAX_KG)
    buyer_ids: list[str] | None = None


class OfferBreakdown(BaseModel):
    buyer_id: str
    buyer_name: str
    buyer_name_en: str | None = None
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
    summary_en: str | None = None


class MarketPriceQuote(BaseModel):
    """Published NABC farm-gate / market quote — never invented."""

    crop: str | None = None
    product: str
    product_name_th: str
    product_name_en: str
    market_th: str
    market_en: str
    province_th: str
    province_en: str
    price_thb_per_kg: float | None = None
    low_thb_per_kg: float | None = None
    high_thb_per_kg: float | None = None
    price_raw: float
    unit_raw: str
    unit: str = "บาท/กก."
    date: str
    n_markets: int | None = None
    source: str
    source_url: str
    period: str = "daily"


class MarketPricesResponse(BaseModel):
    quotes: list[MarketPriceQuote]
    refreshed: bool = False
    disclaimer_th: str = (
        "ราคาอ้างอิงจาก NABC ไม่ใช่การรับประกันข้อเสนอจากผู้ซื้อรายใด"
    )
    disclaimer_en: str = (
        "NABC reference prices are not a guaranteed buyer offer."
    )


class AnalyseOfferRequest(BaseModel):
    model_config = _FINITE
    crop: str
    quantity_kg: float = Field(gt=0, le=MAX_KG)
    offer_thb_per_kg: float = Field(gt=0, le=MAX_THB_PER_KG)
    transport_thb: float | None = Field(default=None, ge=0, le=MAX_THB)
    distance_km: float = Field(default=0, ge=0, le=MAX_KM)
    # Same limits as the engine's AnalyseOfferInput, so bad input is a 422, not a 500.
    transport_cost_per_km_thb: float = Field(default=12, ge=0, le=MAX_THB_PER_KG)
    truck_capacity_kg: float = Field(default=5000, gt=0, le=MAX_KG)
    round_trip: bool = True
    commission_pct: float = Field(default=0, ge=0, le=100)
    fixed_fees_thb: float = Field(default=0, ge=0, le=MAX_THB)
    quality_deduction_pct: float = Field(default=0, ge=0, le=100)
    days_to_payment: int = Field(default=0, ge=0, le=3650)
    grade_label: str | None = None
    payment_terms: str | None = None


class AnalyseOfferResponse(BaseModel):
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
    reference_thb_per_kg: float | None = None
    reference_date: str | None = None
    reference_source: str | None = None
    reference_low_thb_per_kg: float | None = None
    reference_high_thb_per_kg: float | None = None
    vs_reference_thb_per_kg: float | None = None
    vs_reference_net_thb_per_kg: float | None = None
    disclaimer_th: str
    disclaimer_en: str
    explanation_th: str = ""
    explanation_en: str = ""


class InsightCard(BaseModel):
    id: str
    type: Literal[
        "sell_timing",
        "savings",
        "affordability",
        "upcoming_expense",
        "cashflow_warning",
    ]
    priority: Literal[1, 2, 3]
    title_th: str
    body_th: str
    title_en: str
    body_en: str
    amount_thb: int | None = None
    action_th: str | None = None
    action_en: str | None = None


class CashflowMonth(BaseModel):
    month: str
    income_thb: int
    expenses_thb: int
    balance_thb: int


class InsightsResponse(BaseModel):
    cashflow_6m: list[CashflowMonth]
    suggested_monthly_saving_thb: int
    cards: list[InsightCard]
    generated_at: str
    source: Literal["llm", "cached"]


class AffordRequest(BaseModel):
    item: str
    cost_thb: int = Field(le=int(MAX_THB))


class AffordabilityResult(BaseModel):
    item: str
    cost_thb: int
    verdict: Literal["yes", "wait", "no"]
    best_month_to_buy: str | None = None
    reasoning_th: str
    reasoning_en: str


class AgentChatRequest(BaseModel):
    farmer_id: str
    message: str
    # App LanguageContext / UI toggle. When set, agent replies in this language
    # as primary (still always returns both reply_th and reply_en).
    prefer_lang: Literal["en", "th"] | None = None


class AgentChatResponse(BaseModel):
    reply_th: str
    reply_en: str
    used_tools: list[str]
    # "llm" when complete() produced the reply; "fallback" for template/canned.
    source: Literal["llm", "fallback"] = "fallback"


class AgentVoiceResponse(BaseModel):
    # Field name kept for contract stability; value is the STT transcript
    # in whatever language was spoken / preferred.
    transcript_th: str
    reply_th: str
    reply_en: str
    source: Literal["llm", "fallback"] = "fallback"


# --- Onboarding records extract (Gemini vision) ---

RecordKind = Literal["sale", "buyer_offer", "expense", "loan"]


class ExtractedRecordItem(BaseModel):
    """One line item from a receipt / offer / loan photo.

    Always ship with verified=False until the farmer confirms in the app.
    Never treat unverified amounts as factual balances.
    """

    model_config = _FINITE
    id: str
    kind: RecordKind
    date: str | None = None  # YYYY-MM-DD
    crop: str | None = None
    quantity_kg: float | None = None
    price_thb_per_kg: float | None = None
    amount_thb: int | None = None
    counterparty: str | None = None
    repayment_terms: str | None = None
    debt_thb: int | None = None
    notes: str | None = None
    verified: bool = False
    source_image: str | None = None


class FinancialHistorySummary(BaseModel):
    """Rolled-up digital financial history from extracted records."""

    total_sales_thb: int = 0
    total_expenses_thb: int = 0
    total_debt_thb: int = 0
    sale_count: int = 0
    expense_count: int = 0
    loan_count: int = 0
    offer_count: int = 0


class ExtractRecordsResponse(BaseModel):
    records: list[ExtractedRecordItem]
    history: FinancialHistorySummary
    source: Literal["gemini", "fallback"] = "fallback"
    verified: bool = False
    disclaimer_th: str
    disclaimer_en: str


class OrganiseHistoryRequest(BaseModel):
    """Re-roll confirmed/edited records into a financial history summary."""

    records: list[ExtractedRecordItem]


class OrganiseHistoryResponse(BaseModel):
    history: FinancialHistorySummary
    verified: bool = False
    disclaimer_th: str = (
        "สรุปจากรายการที่คุณยืนยันแล้วเท่านั้น — ไม่มีการแต่งราคา"
    )
    disclaimer_en: str = (
        "Summary from your confirmed records only — no invented prices."
    )


# --- Onboarding satellite parcel detect (Gemini vision) ---


class ParcelBoxNorm(BaseModel):
    """Normalized 0–1 bounding box on the satellite image (top-left origin)."""

    x: float
    y: float
    width: float
    height: float


class DetectedParcel(BaseModel):
    """One AI-proposed field box. Crop label is chosen by the farmer in the app."""

    id: str
    box: ParcelBoxNorm
    confidence: float | None = None


class DetectParcelsResponse(BaseModel):
    parcels: list[DetectedParcel]
    source: Literal["gemini", "fallback"] = "fallback"
    disclaimer_th: str
    disclaimer_en: str
