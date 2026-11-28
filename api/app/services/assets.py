"""Asset overview (T3).

Valuation rules:
    land       = quantity (rai) * unit_value_thb (price per rai)
    equipment  = quantity * unit_value_thb * remaining-life fraction
                 (straight-line over useful_life_years, floored at 10% salvage value)
    livestock  = quantity * unit_value_thb
    crop       = expected harvest income * 0.8  (risk discount), one item per plot,
                 taken from services.harvest.predict(). `crop` rows in the assets
                 table are only used if the farmer has no plots (avoids double counting).

    net_worth_thb = total_value_thb + cash_on_hand_thb + savings_thb - debt_thb

Public API:
    overview(farmer_id, *, farmer=None, assets=None, harvest=None, today=None) -> dict
returns a dict matching `AssetOverview` in shared/contracts.md.
"""

from __future__ import annotations

from datetime import date

from app.services import harvest as harvest_service
from app.services.harvest import CROP_NAME_TH, round_half_up

ASSET_TYPES = ("land", "equipment", "livestock", "crop")
CROP_RISK_DISCOUNT = 0.8
SALVAGE_FRACTION = 0.10


def equipment_value(unit_value: float, quantity: float, purchase_year: int | None,
                    useful_life_years: int | None, today: date) -> tuple[float, int]:
    """(value, depreciation % applied)."""
    new_value = float(unit_value) * float(quantity)
    if not purchase_year or not useful_life_years or useful_life_years <= 0:
        return new_value, 0
    age = max(0, today.year - int(purchase_year))
    remaining = max(SALVAGE_FRACTION, 1 - age / float(useful_life_years))
    return new_value * remaining, round_half_up((1 - remaining) * 100)


def _item(asset: dict, today: date) -> dict:
    a_type = asset["type"]
    qty = float(asset.get("quantity", 1) or 0)
    unit = float(asset.get("unit_value_thb", 0) or 0)
    note = None

    if a_type == "equipment":
        value, dep = equipment_value(unit, qty, asset.get("purchase_year"),
                                     asset.get("useful_life_years"), today)
        if asset.get("purchase_year"):
            note = f"ซื้อปี {int(asset['purchase_year']) + 543} · ค่าเสื่อม {dep}%"
    elif a_type == "land":
        value = qty * unit
        note = f"{qty:g} ไร่ × ฿{round_half_up(unit):,}/ไร่"
    else:  # livestock, or crop rows when there are no plots
        value = qty * unit
        if a_type == "livestock":
            note = f"{qty:g} ตัว × ฿{round_half_up(unit):,}"

    item = {
        "id": str(asset["id"]),
        "name": asset.get("name", a_type),
        "type": a_type,
        "quantity": qty,
        "value_thb": round_half_up(value),
    }
    if note:
        item["note_th"] = note
    return item


def _crop_items(predictions: list[dict]) -> list[dict]:
    items = []
    for p in predictions:
        expected = p["income_thb"]["expected"]
        name_th = CROP_NAME_TH.get(p["crop"], p["crop"])
        items.append({
            "id": f"crop-{p['plot_id']}",
            "name": f"{name_th} (ในแปลง)",
            "type": "crop",
            "quantity": p["area_rai"],
            "value_thb": round_half_up(expected * CROP_RISK_DISCOUNT),
            "note_th": f"รายได้คาดการณ์ ฿{expected:,} × 80% (เผื่อความเสี่ยง)",
        })
    return items


def overview(
    farmer_id: str,
    *,
    farmer: dict | None = None,
    assets: list[dict] | None = None,
    harvest: list[dict] | None = None,
    today: date | None = None,
) -> dict:
    today = today or harvest_service.demo_today()
    if farmer is None or assets is None:
        from app import data  # T1's data access layer

        if farmer is None:
            farmer = data.get_farmer(farmer_id)
        if assets is None:
            assets = data.get_assets(farmer_id)
    if harvest is None:
        harvest = harvest_service.predict(farmer_id, today=today)

    assets = [a for a in assets if a.get("farmer_id", farmer_id) == farmer_id]
    items = [_item(a, today) for a in assets if a["type"] != "crop" or not harvest]
    items += _crop_items(harvest)

    order = {t: i for i, t in enumerate(ASSET_TYPES)}
    items.sort(key=lambda i: (order.get(i["type"], 99), -i["value_thb"]))

    by_type = [
        {"type": t, "value_thb": sum(i["value_thb"] for i in items if i["type"] == t)}
        for t in ASSET_TYPES
    ]
    total = sum(b["value_thb"] for b in by_type)
    farmer = farmer or {}
    net_worth = (
        total
        + int(farmer.get("cash_on_hand_thb", 0) or 0)
        + int(farmer.get("savings_thb", 0) or 0)
        - int(farmer.get("debt_thb", 0) or 0)
    )
    return {
        "total_value_thb": total,
        "by_type": by_type,
        "items": items,
        "net_worth_thb": net_worth,
    }
