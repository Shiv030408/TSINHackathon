"""Asset overview (T3).

Valuation rules:
    land       = quantity (rai) * unit_value_thb (price per rai)
    equipment  = quantity * unit_value_thb * remaining-life fraction
                 (straight-line over useful_life_years, floored at 10% salvage value)
    livestock  = cattle, buffalo, pigs: quantity * live weight (kg) * FAOSTAT
                 farm-gate live-weight price for Thailand (latest year,
                 app/datasets/faostat_thai_livestock_prices.csv); other animals,
                 or if the dataset is missing: quantity * unit_value_thb
    crop       = the low end of the expected harvest income range (the price
                 forecast's 10th percentile x low yield), one item per plot,
                 taken from services.harvest.predict(). Falls back to
                 expected * 0.8 if there is no range. `crop` rows in the assets
                 table are only used if the farmer has no plots (avoids double counting).

    net_worth_thb = total_value_thb + cash_on_hand_thb + savings_thb - debt_thb

Public API:
    overview(farmer_id, *, farmer=None, assets=None, harvest=None, today=None) -> dict
returns a dict matching `AssetOverview` in shared/contracts.md.
"""

from __future__ import annotations

import csv
from datetime import date
from functools import lru_cache
from pathlib import Path

from app.services import harvest as harvest_service
from app.services.harvest import CROP_NAME_EN, CROP_NAME_TH, round_half_up

ASSET_TYPES = ("land", "equipment", "livestock", "crop")
CROP_RISK_DISCOUNT = 0.8
SALVAGE_FRACTION = 0.10

LIVESTOCK_PRICES_PATH = (Path(__file__).resolve().parents[1] / "datasets"
                         / "faostat_thai_livestock_prices.csv")
# Typical live weight per head (assumptions; an asset row's `live_weight_kg` wins).
# Thai native/crossbred beef cattle, swamp buffalo, a pig at market weight.
LIVE_WEIGHT_KG: dict[str, float] = {"cattle": 250.0, "buffalo": 400.0, "pig": 100.0}
# Asset names that mean each species. Chickens and ducks are left to the
# farmer's own value: FAOSTAT's price is for broilers, not village chickens.
SPECIES_NAMES: dict[str, tuple[str, ...]] = {
    "cattle": ("วัว", "โค", "cattle", "cow"),
    "buffalo": ("ควาย", "กระบือ", "buffalo"),
    "pig": ("หมู", "สุกร", "pig", "swine"),
}

# English names for the demo seed's Thai asset names (seed has no name_en column).
# An asset row's own `name_en` wins; unknown names fall back to Thai in the UI.
ASSET_NAME_EN: dict[str, str] = {
    "ที่นาข้าวหอมมะลิ": "Jasmine rice paddy",
    "ที่ปลูกมันสำปะหลัง": "Cassava field",
    "รถไถเดินตาม": "Walk-behind tractor",
    "เครื่องสูบน้ำ": "Water pump",
    "เครื่องเกี่ยวข้าวมือสอง": "Second-hand rice harvester",
    "รถอีแต๋น": "Farm truck (e-taen)",
    "เครื่องพ่นยา": "Sprayer",
    "วัว": "Cattle",
    "ไก่บ้าน": "Village chickens",
}


def _num(value, default: float = 0.0) -> float:
    """float() that tolerates None / '' / numeric strings from Supabase."""
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def _int_or_none(value) -> int | None:
    n = _num(value, default=0.0)
    return int(n) if n else None


def equipment_value(unit_value: float, quantity: float, purchase_year: int | None,
                    useful_life_years: int | None, today: date) -> tuple[float, int]:
    """(value, depreciation % applied)."""
    new_value = _num(unit_value) * _num(quantity)
    purchase_year, useful_life_years = _int_or_none(purchase_year), _int_or_none(useful_life_years)
    if not purchase_year or not useful_life_years or useful_life_years <= 0:
        return new_value, 0
    age = max(0, today.year - int(purchase_year))
    remaining = max(SALVAGE_FRACTION, 1 - age / float(useful_life_years))
    return new_value * remaining, round_half_up((1 - remaining) * 100)


@lru_cache(maxsize=1)
def livestock_prices() -> dict[str, tuple[int, float]]:
    """species -> (latest year, THB per kg live weight) from FAOSTAT. {} if no file."""
    out: dict[str, tuple[int, float]] = {}
    if not LIVESTOCK_PRICES_PATH.exists():
        return out
    with LIVESTOCK_PRICES_PATH.open(encoding="utf-8") as f:
        for r in csv.DictReader(f):
            year, price = int(r["year"]), float(r["price_thb_per_kg_live"])
            if price > 0 and year >= out.get(r["species"], (0, 0.0))[0]:
                out[r["species"]] = (year, price)
    return out


def species_of(asset: dict) -> str | None:
    names = f"{asset.get('name') or ''} {asset.get('name_en') or ''}".lower()
    for species, keys in SPECIES_NAMES.items():
        if any(k in names for k in keys):
            return species
    return None


def livestock_unit_value(asset: dict) -> tuple[float, str, str] | None:
    """(THB per head, note_th, note_en) from FAOSTAT live-weight prices, or None."""
    species = species_of(asset)
    price = livestock_prices().get(species) if species else None
    if price is None:
        return None
    year, thb_per_kg = price
    weight = _num(asset.get("live_weight_kg")) or LIVE_WEIGHT_KG[species]
    unit = weight * thb_per_kg
    qty = _num(asset.get("quantity"), default=1.0)
    return (unit,
            f"{qty:g} ตัว × {weight:g} กก. × ฿{thb_per_kg:.0f}/กก. (ราคา FAOSTAT {year + 543})",
            f"{qty:g} head × {weight:g} kg × ฿{thb_per_kg:.0f}/kg (FAOSTAT {year})")


def _item(asset: dict, today: date) -> dict:
    a_type = asset.get("type")
    if a_type not in ASSET_TYPES:
        # Unknown types (e.g. "vehicle") are machinery-like: value them as
        # equipment so they count in by_type, total and net worth.
        a_type = "equipment"
    qty = _num(asset.get("quantity"), default=1.0) if asset.get("quantity") is not None else 1.0
    unit = _num(asset.get("unit_value_thb"))
    note = note_en = None

    if a_type == "equipment":
        value, dep = equipment_value(unit, qty, asset.get("purchase_year"),
                                     asset.get("useful_life_years"), today)
        year = _int_or_none(asset.get("purchase_year"))
        if year:
            note = f"ซื้อปี {year + 543} · ค่าเสื่อม {dep}%"
            note_en = f"Bought {year} · {dep}% depreciated"
    elif a_type == "land":
        value = qty * unit
        note = f"{qty:g} ไร่ × ฿{round_half_up(unit):,}/ไร่"
        note_en = f"{qty:g} rai × ฿{round_half_up(unit):,}/rai"
    else:  # livestock, or crop rows when there are no plots
        market = livestock_unit_value(asset) if a_type == "livestock" else None
        if market is not None:
            unit, note, note_en = market
        value = qty * unit
        if a_type == "livestock" and market is None:
            note = f"{qty:g} ตัว × ฿{round_half_up(unit):,}"
            note_en = f"{qty:g} head × ฿{round_half_up(unit):,}"

    name = asset.get("name") or a_type
    item = {
        "id": str(asset.get("id") or name),
        "name": name,
        "type": a_type,
        "quantity": qty,
        "value_thb": round_half_up(value),
    }
    name_en = asset.get("name_en") or ASSET_NAME_EN.get(name)
    if name_en:
        item["name_en"] = name_en
    if note:
        item["note_th"] = note
        item["note_en"] = note_en
    return item


def _crop_items(predictions: list[dict]) -> list[dict]:
    """Value a crop still in the field at the low end of its income range: a
    cautious value that past prices and yields fell below only ~1 time in 10."""
    items = []
    for p in predictions:
        expected = p["income_thb"]["expected"]
        low = p["income_thb"].get("low")
        name_th = CROP_NAME_TH.get(p["crop"], p["crop"])
        name_en = CROP_NAME_EN.get(p["crop"], p["crop"])
        if low is not None and 0 <= low < expected:
            value = low
            note_th = f"รายได้คาดการณ์ ฿{expected:,} · ใช้ค่าต่ำสุดของช่วง ฿{low:,} (เผื่อความเสี่ยง)"
            note_en = f"Expected income ฿{expected:,} · valued at the low end ฿{low:,} (risk)"
        else:
            value = round_half_up(expected * CROP_RISK_DISCOUNT)
            note_th = f"รายได้คาดการณ์ ฿{expected:,} × 80% (เผื่อความเสี่ยง)"
            note_en = f"Expected income ฿{expected:,} × 80% (risk discount)"
        items.append({
            "id": f"crop-{p['plot_id']}",
            "name": f"{name_th} (ในแปลง)",
            "name_en": f"{name_en} (in field)",
            "type": "crop",
            "quantity": p["area_rai"],
            "value_thb": value,
            "note_th": note_th,
            "note_en": note_en,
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
