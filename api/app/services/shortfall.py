"""Deterministic cash shortfall from farmer liquid cash + insights cashflow."""

from __future__ import annotations

from app import data
from app.services import insights as insights_service


def cash_shortfall(farmer_id: str) -> dict:
    farmer = data.get_farmer(farmer_id)
    if farmer is None:
        raise ValueError("FARMER_NOT_FOUND")

    cash = int(farmer.get("cash_on_hand_thb", 0))
    savings = int(farmer.get("savings_thb", 0))
    debt = int(farmer.get("debt_thb", 0))
    liquid = cash + savings

    cashflow = insights_service.project_cashflow(farmer_id)
    facts = insights_service._facts(farmer_id, cashflow)

    next_exp = facts.get("next_large_expense")
    next_brief = None
    shortfall_vs_next = 0
    if next_exp:
        amount = int(next_exp.get("amount_thb", 0))
        next_brief = {
            "due_date": str(next_exp.get("due_date", ""))[:10],
            "label_th": str(next_exp.get("label") or "ค่าใช้จ่ายก้อนใหญ่"),
            "label_en": str(next_exp.get("label_en") or "large expense"),
            "amount_thb": amount,
        }
        shortfall_vs_next = max(0, amount - liquid)

    lowest_month = facts.get("lowest_balance_month")
    lowest_bal = int(facts.get("lowest_balance_thb", 0))
    projected_shortfall = max(0, -lowest_bal)
    saving = int(facts.get("suggested_monthly_saving_thb", 0))

    if projected_shortfall > 0:
        summary_th = (
            f"คาดว่าเงินสดจะขาดประมาณ ฿{projected_shortfall:,} "
            f"ในเดือน {lowest_month} — เงินสด+ออมตอนนี้ ฿{liquid:,}"
        )
        summary_en = (
            f"Projected cash shortfall about ฿{projected_shortfall:,} "
            f"in {lowest_month} — liquid now ฿{liquid:,}"
        )
    elif shortfall_vs_next > 0 and next_brief:
        summary_th = (
            f"เงินสด+ออม ฿{liquid:,} ยังไม่พอสำหรับ{next_brief['label_th']} "
            f"฿{next_brief['amount_thb']:,} (ขาด ฿{shortfall_vs_next:,})"
        )
        summary_en = (
            f"Liquid ฿{liquid:,} is ฿{shortfall_vs_next:,} short of "
            f"{next_brief['label_en']} ฿{next_brief['amount_thb']:,}"
        )
    else:
        summary_th = (
            f"เงินสด+ออม ฿{liquid:,} ครอบคลุมค่าใช้จ่ายก้อนถัดไปได้ "
            f"— เป้าออมเดือนละ ฿{saving:,}"
        )
        summary_en = (
            f"Liquid ฿{liquid:,} covers the next large expense "
            f"— suggested saving ฿{saving:,}/month"
        )

    return {
        "cash_on_hand_thb": cash,
        "savings_thb": savings,
        "debt_thb": debt,
        "liquid_thb": liquid,
        "next_expense": next_brief,
        "shortfall_vs_next_expense_thb": shortfall_vs_next,
        "lowest_balance_month": lowest_month,
        "lowest_balance_thb": lowest_bal,
        "projected_shortfall_thb": projected_shortfall,
        "suggested_monthly_saving_thb": saving,
        "summary_th": summary_th,
        "summary_en": summary_en,
    }
