"""T2 deterministic farm cashflow projections and AI insight cards."""

from __future__ import annotations

import json
import math
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any

from app import data, llm
from app.models import AffordabilityResult, CashflowMonth, InsightCard, InsightsResponse
from app.mock_loader import load_mock

MONTHS = 6
CACHE_PATH = Path(__file__).resolve().parents[1] / "cache" / "insights.json"
_MEMORY_CACHE: dict[str, InsightsResponse] = {}
# Bump when card logic changes so cached cards from older code are not served.
CACHE_VERSION = 3  # 3: harvest in Dec, NSO living costs (old cards said "short ฿600")


def _month_key(value: date) -> str:
    return value.strftime("%Y-%m")


def _add_month(value: date, offset: int) -> date:
    index = value.year * 12 + value.month - 1 + offset
    year, month = divmod(index, 12)
    return date(year, month + 1, 1)


def _round_baht(value: float) -> int:
    return math.floor(value + 0.5) if value >= 0 else math.ceil(value - 0.5)


def _monthly_buffer(farmer_id: str, cashflow: list[CashflowMonth]) -> int:
    """Estimate one ordinary month of recurring costs, excluding one-offs."""
    latest: dict[str, tuple[str, int, str]] = {}
    for txn in data.get_transactions(farmer_id):
        if txn.get("kind") != "expense" or txn.get("recurring") not in {"monthly", "yearly"}:
            continue
        category = str(txn.get("category", "other"))
        tx_date = str(txn.get("date", "0000-00-00"))
        current = latest.get(category)
        if current is None or tx_date > current[0]:
            latest[category] = (tx_date, int(txn.get("amount_thb", 0)), str(txn["recurring"]))
    recurring_cost = sum(amount if cadence == "monthly" else math.ceil(amount / 12) for _, amount, cadence in latest.values())
    if recurring_cost:
        return recurring_cost
    return min((month.expenses_thb for month in cashflow if month.expenses_thb > 0), default=0)


def _harvest_predictions(farmer_id: str) -> list[dict[str, Any]]:
    """Use T3's service when it exists; otherwise use its shared demo mock."""
    try:
        from app.services.harvest import predict  # type: ignore[import-not-found]

        rows = predict(farmer_id)
        return [row.model_dump() if hasattr(row, "model_dump") else dict(row) for row in rows]
    except (ImportError, AttributeError, TypeError):
        return list(load_mock("harvest.json"))


# Crops whose harvest can be stored for weeks: rice paddy, dried maize, rubber sheet.
# Fresh cassava root, cane, oil palm bunches and pineapple must be sold in days.
_STORABLE = {"jasmine_rice", "maize", "rubber"}


def _harvest_sale_facts(farmer_id: str) -> list[dict[str, Any]]:
    """Per planted crop: when it can be sold and at what price (T3 forecast).

    Sell timing only looks at months from the harvest onwards: advice to sell a
    crop before it exists is meaningless. Prices come from T3's harvest service,
    which uses the real-data price model (app.services.price_model).
    """
    try:
        from app.services.harvest import CROP_NAME_EN, CROP_NAME_TH
    except ImportError:
        CROP_NAME_EN, CROP_NAME_TH = {}, {}
    sales = []
    for p in _harvest_predictions(farmer_id):
        crop = str(p.get("crop", ""))
        income = p.get("income_thb") or {}
        sales.append({
            "crop": crop,
            "name_th": CROP_NAME_TH.get(crop, crop),
            "name_en": CROP_NAME_EN.get(crop, crop.replace("_", " ")),
            "harvest_date": str(p.get("expected_harvest_date", "")),
            "price_thb_per_kg": float(p.get("forecast_price_thb_per_kg", 0)),
            "income_expected_thb": int(income.get("expected", 0)),
            "income_low_thb": int(income.get("low", 0)),
            "income_high_thb": int(income.get("high", 0)),
            "storable": crop in _STORABLE,
        })
    return sales


def project_cashflow(
    farmer_id: str,
    *,
    start_month: date | None = None,
    months: int = MONTHS,
) -> list[CashflowMonth]:
    """Project recurring flows, due expenses, and harvest income month by month."""
    if months < 1:
        raise ValueError("months_must_be_positive")
    if start_month is None:
        # Seed/demo data represents a fixed timeline. Advance from its latest
        # transaction month so the planned upcoming expenses remain forecastable.
        dated = [
            date.fromisoformat(str(txn["date"])[:10]).replace(day=1)
            for txn in data.get_transactions(farmer_id)
            if txn.get("date")
        ]
        start = _add_month(max(dated), 1) if dated else date.today().replace(day=1)
    else:
        start = start_month.replace(day=1)
    keys = [_month_key(_add_month(start, i)) for i in range(months)]
    income = {key: 0 for key in keys}
    expenses = {key: 0 for key in keys}

    # The latest transaction for each recurring category is the best available
    # estimate; older repeated rows must not multiply the monthly projection.
    recurring: dict[tuple[str, str], tuple[str, int, str]] = {}
    for txn in data.get_transactions(farmer_id):
        cadence = txn.get("recurring", "none")
        if cadence not in {"monthly", "yearly"}:
            continue
        key = (str(txn.get("kind", "expense")), str(txn.get("category", "other")))
        tx_date = str(txn.get("date", "0000-00-00"))
        current = recurring.get(key)
        if current is None or tx_date > current[0]:
            recurring[key] = (tx_date, int(txn.get("amount_thb", 0)), cadence)

    for i, key in enumerate(keys):
        month_date = _add_month(start, i)
        for (kind, _category), (source_date, amount, cadence) in recurring.items():
            if cadence == "yearly" and date.fromisoformat(source_date).month != month_date.month:
                continue
            (income if kind == "income" else expenses)[key] += amount

    for due in data.get_upcoming_expenses(farmer_id):
        try:
            due_date = date.fromisoformat(str(due["due_date"]))
        except (KeyError, ValueError):
            continue
        key = _month_key(due_date)
        if key in expenses:
            expenses[key] += int(due.get("amount_thb", 0))

    for prediction in _harvest_predictions(farmer_id):
        try:
            harvest_date = date.fromisoformat(str(prediction["expected_harvest_date"]))
        except (KeyError, ValueError):
            continue
        key = _month_key(harvest_date)
        if key in income:
            amount = prediction.get("income_thb", {}).get("expected", 0)
            income[key] += int(amount)

    balance = int((data.get_farmer(farmer_id) or {}).get("cash_on_hand_thb", 0))
    output: list[CashflowMonth] = []
    for key in keys:
        balance += income[key] - expenses[key]
        output.append(CashflowMonth(
            month=key,
            income_thb=income[key],
            expenses_thb=expenses[key],
            balance_thb=balance,
        ))
    return output


def _facts(farmer_id: str, cashflow: list[CashflowMonth]) -> dict[str, Any]:
    farmer = data.get_farmer(farmer_id) or {}
    upcoming = data.get_upcoming_expenses(farmer_id)
    now_month = cashflow[0].month if cashflow else _month_key(date.today().replace(day=1))
    future_expenses = [e for e in upcoming if str(e.get("due_date", ""))[:7] >= now_month]
    big_expense = max(future_expenses, key=lambda row: int(row.get("amount_thb", 0)), default=None)
    lowest = min(cashflow, key=lambda row: row.balance_thb)
    liquid = int(farmer.get("cash_on_hand_thb", 0)) + int(farmer.get("savings_thb", 0))
    buffer = _monthly_buffer(farmer_id, cashflow)
    if big_expense:
        due_month = str(big_expense.get("due_date", ""))[:7]
        due = date.fromisoformat(due_month + "-01")
        forecast_start = date.fromisoformat(now_month + "-01")
        months_until_due = max(1, (due.year - forecast_start.year) * 12 + due.month - forecast_start.month)
        target = int(big_expense.get("amount_thb", 0)) + buffer
        saving = max(0, math.ceil((target - liquid) / months_until_due))
    else:
        saving = max(0, math.ceil(buffer * 0.1))

    harvest_sales = _harvest_sale_facts(farmer_id)

    return {
        "cashflow_6m": [month.model_dump() for month in cashflow],
        "lowest_balance_month": lowest.month,
        "lowest_balance_thb": lowest.balance_thb,
        "available_cash_and_savings_thb": liquid,
        "next_large_expense": big_expense,
        "monthly_buffer_thb": buffer,
        "suggested_monthly_saving_thb": saving,
        "harvest_sales": harvest_sales,
    }


def _template_cards(facts: dict[str, Any]) -> list[InsightCard]:
    cards: list[InsightCard] = []
    expense = facts.get("next_large_expense")
    if expense:
        due_label = str(expense.get("due_date", ""))[:7]
        amount = int(expense.get("amount_thb", 0))
        label_th = str(expense.get("label") or "ค่าใช้จ่ายก้อนใหญ่")
        label_en = str(expense.get("label_en") or "a large expense")
        cards.append(InsightCard(
            id="upcoming-expense", type="upcoming_expense", priority=1,
            title_th=f"เตรียมเงินสำหรับ{label_th}",
            body_th=f"ครบกำหนดเดือน {due_label} จำนวน ฿{amount:,} ควรแยกเงินส่วนนี้ไว้ก่อนใช้จ่ายอื่น",
            title_en=f"Plan for {label_en}",
            body_en=f"฿{amount:,} is due in {due_label}. Set it aside before other spending.",
            amount_thb=amount, action_th="กันเงินก้อนนี้ไว้ล่วงหน้า", action_en="Set this money aside in advance.",
        ))
    low_month = facts["lowest_balance_month"]
    low_amount = int(facts["lowest_balance_thb"])
    if low_amount < 0:
        short = -low_amount
        cards.append(InsightCard(
            id="cashflow-low", type="cashflow_warning", priority=1,
            title_th=f"เงินสดไม่พอ ฿{short:,} ในเดือน {low_month}",
            body_th=f"คาดว่าเงินสดจะติดลบประมาณ ฿{short:,} ในเดือนนี้ ควรชะลอรายจ่ายที่ไม่จำเป็นหรือใช้เงินออม",
            title_en=f"Cash short by ฿{short:,} in {low_month}",
            body_en=f"Projected cash falls about ฿{short:,} below zero. Delay non-essential spending or use savings.",
            amount_thb=short, action_th="ตรวจเงินคงเหลือก่อนซื้อของชิ้นใหญ่",
            action_en="Check your balance before a large purchase.",
        ))
    else:
        cards.append(InsightCard(
            id="cashflow-low", type="cashflow_warning", priority=1,
            title_th=f"เงินคงเหลือต่ำสุดในเดือน {low_month}",
            body_th=f"คาดว่าเงินสดสะสมจะเหลือประมาณ ฿{low_amount:,} ในเดือนนี้ ควรชะลอรายจ่ายที่ไม่จำเป็น",
            title_en=f"Lowest projected cash is in {low_month}",
            body_en=f"Projected cash falls to about ฿{low_amount:,}. Delay non-essential spending.",
            amount_thb=low_amount, action_th="ตรวจเงินคงเหลือก่อนซื้อของชิ้นใหญ่",
            action_en="Check your balance before a large purchase.",
        ))
    saving = int(facts["suggested_monthly_saving_thb"])
    cards.append(InsightCard(
        id="monthly-saving", type="savings", priority=2,
        title_th=f"ตั้งเป้าออมเดือนละ ฿{saving:,}",
        body_th="เป้าหมายนี้ช่วยเตรียมค่าใช้จ่ายก้อนใหญ่และกันเงินสำรองจากกระแสเงินสดที่คาดการณ์",
        title_en=f"Aim to save ฿{saving:,} each month",
        body_en="This target helps cover the next large expense and keep a cash buffer.",
        amount_thb=saving, action_th="แบ่งเงินออมทันทีเมื่อมีรายรับ",
        action_en="Set aside savings as soon as income arrives.",
    ))
    perishable_text = {
        "cassava": ("หัวมันสดเสียเร็ว ควรนัดผู้ซื้อไว้ก่อนขุดและขายภายในไม่กี่วัน",
                    "Fresh roots spoil within days, so line up a buyer before digging."),
        "oil_palm": ("ทะลายปาล์มต้องถึงลานเทหรือโรงสกัดภายใน 1–2 วันหลังตัด ควรนัดผู้รับซื้อไว้ก่อน",
                     "Fresh bunches must reach the mill within about 24–48 hours of cutting, "
                     "so book a buyer first."),
        "sugarcane": ("อ้อยต้องส่งโรงงานภายในวันที่ตัดในช่วงเปิดหีบ ควรจองคิวโรงงานไว้ก่อน",
                      "Cut cane must reach the mill within a day during the crushing season, "
                      "so book a mill quota first."),
        "pineapple": ("สับปะรดสุกเก็บได้เพียงไม่กี่วัน ควรนัดผู้ซื้อไว้ก่อนเก็บ",
                      "Ripe fruit keeps only a few days, so line up a buyer before picking."),
    }
    for sale in facts.get("harvest_sales", []):
        price = sale["price_thb_per_kg"]
        month = sale["harvest_date"][:7]
        lo, hi = sale["income_low_thb"], sale["income_high_thb"]
        if sale["storable"]:
            body_th = (f"คาดว่าเก็บเกี่ยวเดือน {month} ราคาประมาณ ฿{price:.2f}/กก. รายได้ราว ฿{lo:,}–฿{hi:,} "
                       "จากข้อมูลราคาจริงปีที่ผ่านมา การเก็บไว้รอขายไม่ได้ให้ราคาดีขึ้นอย่างแน่นอน "
                       "เทียบข้อเสนอผู้ซื้อก่อนขาย")
            body_en = (f"Harvest expected in {month} at about ฿{price:.2f}/kg, income ฿{lo:,}–฿{hi:,}. "
                       "Real farm-gate prices show no reliable gain from storing to sell later, "
                       "so compare buyer offers at harvest.")
            action_th, action_en = "เปิด FairPrice เทียบผู้ซื้อตอนเก็บเกี่ยว", "Compare buyers in FairPrice at harvest."
        else:
            tip_th, tip_en = perishable_text.get(sale["crop"], (
                "ผลผลิตสดเก็บไว้ได้ไม่นาน ควรนัดผู้ซื้อไว้ก่อนเก็บเกี่ยว",
                "The fresh crop keeps only days, so line up a buyer before harvest."))
            body_th = (f"คาดว่าเก็บเกี่ยวเดือน {month} ราคาประมาณ ฿{price:.2f}/กก. รายได้ราว ฿{lo:,}–฿{hi:,} "
                       + tip_th)
            body_en = (f"Harvest expected in {month} at about ฿{price:.2f}/kg, income ฿{lo:,}–฿{hi:,}. "
                       + tip_en)
            action_th, action_en = "นัดผู้ซื้อก่อนเก็บเกี่ยว", "Book a buyer before harvest."
        cards.append(InsightCard(
            id=f"sell-{sale['crop']}", type="sell_timing", priority=2,
            title_th=f"ขาย{sale['name_th']}ช่วงเก็บเกี่ยว {month}",
            body_th=body_th,
            title_en=f"Sell {sale['name_en'].lower()} at harvest ({month})",
            body_en=body_en,
            amount_thb=sale["income_expected_thb"], action_th=action_th, action_en=action_en,
        ))
    if len(cards) < 3:
        recurring_expenses = max((row["expenses_thb"] for row in facts["cashflow_6m"]), default=0)
        cards.append(InsightCard(
            id="monthly-costs", type="cashflow_warning", priority=2,
            title_th=f"กันค่าใช้จ่ายประจำอย่างน้อย ฿{recurring_expenses:,}",
            body_th="ยอดนี้อิงจากค่าใช้จ่ายและกำหนดชำระที่มีในข้อมูล ควรทบทวนเมื่อมีรายการใหม่",
            title_en=f"Reserve at least ฿{recurring_expenses:,} for monthly costs",
            body_en="This estimate uses the recurring costs and due items currently available.",
            amount_thb=recurring_expenses, action_th="ตรวจรายการค่าใช้จ่ายประจำทุกเดือน",
            action_en="Review recurring costs each month.",
        ))
    return cards[:5]


def _read_cache(farmer_id: str, facts: dict[str, Any]) -> InsightsResponse | None:
    memory = _MEMORY_CACHE.get(farmer_id)
    if memory is not None:
        candidate = memory.model_copy(update={"source": "cached"})
        has_due = any(card.type == "upcoming_expense" for card in candidate.cards)
        if bool(facts.get("next_large_expense")) == has_due:
            return candidate
    try:
        raw = json.loads(CACHE_PATH.read_text(encoding="utf-8"))
        if raw.get("farmer_id") != farmer_id or raw.get("cache_version") != CACHE_VERSION:
            return None
        raw["source"] = "cached"
        candidate = InsightsResponse.model_validate(raw)
        has_due = any(card.type == "upcoming_expense" for card in candidate.cards)
        if bool(facts.get("next_large_expense")) != has_due:
            return None
        _MEMORY_CACHE[farmer_id] = candidate
        return candidate
    except (OSError, ValueError, TypeError):
        return None


def invalidate_cache() -> None:
    """Forget cached cards (memory + file); called by app.data after any user edit."""
    _MEMORY_CACHE.clear()
    try:
        CACHE_PATH.unlink(missing_ok=True)
    except OSError:
        pass


def _write_cache(farmer_id: str, result: InsightsResponse) -> None:
    _MEMORY_CACHE[farmer_id] = result.model_copy(deep=True)
    try:
        CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
        payload = result.model_dump(mode="json")
        payload["farmer_id"] = farmer_id
        payload["cache_version"] = CACHE_VERSION
        CACHE_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    except OSError:
        # An unwritable cache must not block the dashboard.
        pass


def get_insights(farmer_id: str) -> dict[str, Any]:
    cashflow = project_cashflow(farmer_id)
    facts = _facts(farmer_id, cashflow)
    fallback = _read_cache(farmer_id, facts)
    prompt = (
        "Create 3 to 5 concise, actionable farm-finance insight cards from the JSON facts. "
        "Do not calculate or invent numbers; use only facts provided. Thai is primary and English is a translation. "
        "Return JSON exactly as {\"cards\":[{\"id\":string,\"type\":string,\"priority\":1|2|3,\"title_th\":string,\"body_th\":string,\"title_en\":string,\"body_en\":string,\"amount_thb\":integer|null,\"action_th\":string|null,\"action_en\":string|null}]}\n"
        + json.dumps(facts, ensure_ascii=False)
    )
    schema = {
        "type": "object", "required": ["cards"],
        "properties": {"cards": {"type": "array", "minItems": 3, "maxItems": 5,
            "items": {"type": "object", "required": ["id", "type", "priority", "title_th", "body_th", "title_en", "body_en"],
                "properties": {"id": {"type": "string"}, "type": {"type": "string"}, "priority": {"type": "integer"},
                    "title_th": {"type": "string"}, "body_th": {"type": "string"}, "title_en": {"type": "string"},
                    "body_en": {"type": "string"}, "amount_thb": {"type": ["integer", "null"]},
                    "action_th": {"type": ["string", "null"]}, "action_en": {"type": ["string", "null"]}}}}},
    }
    try:
        raw = json.loads(llm.complete(prompt, json_schema=schema, system="You are a careful Thai farm financial assistant. Arithmetic is already done; never change numeric facts."))
        cards = [InsightCard.model_validate(card) for card in raw["cards"]]
        if not 3 <= len(cards) <= 5:
            raise ValueError("invalid_card_count")
        result = InsightsResponse(
            cashflow_6m=cashflow,
            suggested_monthly_saving_thb=facts["suggested_monthly_saving_thb"],
            cards=sorted(cards, key=lambda card: (card.priority, card.id)),
            generated_at=datetime.now(UTC).isoformat(timespec="seconds").replace("+00:00", "Z"),
            source="llm",
        )
        _write_cache(farmer_id, result)
        return result.model_dump(mode="json")
    except Exception:
        if fallback:
            fallback.cashflow_6m = cashflow
            fallback.suggested_monthly_saving_thb = facts["suggested_monthly_saving_thb"]
            return fallback.model_dump(mode="json")
        result = InsightsResponse(
            cashflow_6m=cashflow,
            suggested_monthly_saving_thb=facts["suggested_monthly_saving_thb"],
            cards=sorted(_template_cards(facts), key=lambda card: (card.priority, card.id)),
            generated_at=datetime.now(UTC).isoformat(timespec="seconds").replace("+00:00", "Z"),
            source="cached",
        )
        _write_cache(farmer_id, result)
        return result.model_dump(mode="json")


def check_affordability(farmer_id: str, item: str, cost_thb: int) -> dict[str, Any]:
    cashflow = project_cashflow(farmer_id)
    farmer = data.get_farmer(farmer_id) or {}
    liquid = int(farmer.get("cash_on_hand_thb", 0)) + int(farmer.get("savings_thb", 0))
    buffer = _monthly_buffer(farmer_id, cashflow)
    balances = [liquid]
    for month in cashflow:
        balances.append(balances[-1] + month.income_thb - month.expenses_thb)
    # Buying in month i lowers every later balance too, so the purchase must keep
    # the buffer in that month AND every month after it, not just the month itself.
    possible_months = [cashflow[i].month for i in range(len(cashflow))
                       if min(balances[i + 1:]) - cost_thb >= buffer]
    if min(balances) - cost_thb >= buffer:
        return AffordabilityResult(
            item=item, cost_thb=cost_thb, verdict="yes", best_month_to_buy=cashflow[0].month,
            reasoning_th=f"ซื้อได้โดยยังเหลือเงินสำรองประมาณ ฿{buffer:,}",
            reasoning_en=f"You can buy it now and keep about ฿{buffer:,} as a reserve.",
        ).model_dump(mode="json")
    if possible_months:
        month = possible_months[0]
        return AffordabilityResult(
            item=item, cost_thb=cost_thb, verdict="wait", best_month_to_buy=month,
            reasoning_th=f"ตอนนี้ควรรอก่อน คาดว่าจะซื้อได้ในเดือน {month} โดยยังเหลือเงินสำรองประมาณ ฿{buffer:,}",
            reasoning_en=f"Wait until {month}; the projection leaves about ฿{buffer:,} in reserve after the purchase.",
        ).model_dump(mode="json")
    return AffordabilityResult(
        item=item, cost_thb=cost_thb, verdict="no",
        reasoning_th="ใน 6 เดือนข้างหน้ายังซื้อโดยรักษาเงินสำรองไว้ไม่ได้ ลองลดงบหรือเพิ่มเงินออมก่อน",
        reasoning_en="The six-month projection does not support this purchase while keeping a cash reserve. Reduce the budget or save more first.",
    ).model_dump(mode="json")
