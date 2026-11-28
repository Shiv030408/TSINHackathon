"""Farmer-entered data: profile/money, plots, assets, transactions, bills, buyer offers.

Writes go to the user-edits overlay in app.data (persisted to
api/app/cache/userdata.json), so every existing feature (insights, harvest,
assets, FairPrice, voice agent) sees them through data.get_table().
Contract: shared/contracts.md "User data (write) endpoints".

No ``from __future__ import annotations`` here: the collection routes are built
in a loop and FastAPI must see the real body model class on each closure.
"""

import datetime as dt
from typing import Annotated, Any, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, StringConstraints, model_validator

from app import data
from app.models import FarmerSummary

router = APIRouter(tags=["userdata"])

NonEmptyStr = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
# Every crop the harvest service can forecast (services/harvest.py KNOWN_CROPS).
Crop = Literal[
    "jasmine_rice", "cassava", "sugarcane", "maize", "pineapple", "rubber", "oil_palm"
]


# --- request models -------------------------------------------------------


class FarmerPatch(BaseModel):
    name: NonEmptyStr | None = None
    name_en: NonEmptyStr | None = None
    province: NonEmptyStr | None = None
    household_size: int | None = Field(default=None, ge=1)
    cash_on_hand_thb: int | None = Field(default=None, ge=0)
    savings_thb: int | None = Field(default=None, ge=0)
    debt_thb: int | None = Field(default=None, ge=0)


class PlotIn(BaseModel):
    crop: Crop
    area_rai: float = Field(gt=0, allow_inf_nan=False)
    planted_on: dt.date
    condition: Literal["good", "average", "poor"]


class AssetIn(BaseModel):
    type: Literal["land", "equipment", "livestock", "crop"]
    name: NonEmptyStr
    name_en: NonEmptyStr | None = None
    quantity: float = Field(gt=0, allow_inf_nan=False)
    unit_value_thb: int = Field(ge=0)
    purchase_year: int = Field(ge=1950, le=2030)
    useful_life_years: int | None = Field(default=None, ge=1)

    @model_validator(mode="after")
    def _default_life(self) -> "AssetIn":
        if self.useful_life_years is None:
            if self.type not in ("land", "livestock"):
                raise ValueError("useful_life_years is required for equipment and crop assets")
            self.useful_life_years = 30
        return self


class TransactionIn(BaseModel):
    date: dt.date
    kind: Literal["income", "expense"]
    category: NonEmptyStr
    amount_thb: int = Field(gt=0)
    recurring: Literal["none", "monthly", "yearly"]


class ExpenseIn(BaseModel):
    due_date: dt.date
    label: NonEmptyStr
    label_en: NonEmptyStr | None = None
    amount_thb: int = Field(gt=0)


class OfferIn(BaseModel):
    name: NonEmptyStr
    type: Literal["mill", "middleman", "cooperative"] = "middleman"
    crop: NonEmptyStr
    offer_thb_per_kg: float = Field(gt=0, allow_inf_nan=False)
    distance_km: float = Field(ge=0, allow_inf_nan=False)
    commission_pct: float = Field(default=0, ge=0, le=100, allow_inf_nan=False)
    fixed_fees_thb: int = Field(default=0, ge=0)
    quality_deduction_pct: float = Field(default=0, ge=0, le=100, allow_inf_nan=False)
    days_to_payment: int = Field(default=0, ge=0)


# --- helpers --------------------------------------------------------------


def _require_farmer(farmer_id: str) -> dict[str, Any]:
    farmer = data.get_farmer(farmer_id)
    if farmer is None:
        raise HTTPException(status_code=404, detail="farmer_not_found")
    return farmer


def _rows(table: str, farmer_id: str) -> list[dict[str, Any]]:
    return [r for r in data.get_table(table) if r.get("farmer_id") == farmer_id]


def _find_row(table: str, farmer_id: str, row_id: str) -> dict[str, Any]:
    for row in _rows(table, farmer_id):
        if row.get("id") == row_id:
            return row
    raise HTTPException(status_code=404, detail="NOT_FOUND")


def _delete(table: str, farmer_id: str, row_id: str) -> dict[str, bool]:
    _find_row(table, farmer_id, row_id)
    if not data.delete_row(table, row_id):
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    return {"ok": True}


# --- profile & money ------------------------------------------------------


@router.patch("/farmers/{farmer_id}/summary", response_model=FarmerSummary)
def patch_summary(farmer_id: str, body: FarmerPatch) -> FarmerSummary:
    _require_farmer(farmer_id)
    fields = {k: v for k, v in body.model_dump(exclude_unset=True).items() if v is not None}
    updated = data.update_farmer(farmer_id, fields)
    if updated is None:
        raise HTTPException(status_code=404, detail="farmer_not_found")
    return FarmerSummary.model_validate(updated)


# --- collections (plots, assets, transactions, expenses) -------------------

# path segment -> (table, body model, id prefix)
COLLECTIONS: dict[str, tuple[str, type[BaseModel], str]] = {
    "plots": ("plots", PlotIn, "plot"),
    "assets": ("assets", AssetIn, "asset"),
    "transactions": ("transactions", TransactionIn, "txn"),
    "expenses": ("upcoming_expenses", ExpenseIn, "exp"),
}


def _register_collection(segment: str, table: str, model: type[BaseModel], prefix: str) -> None:
    path = f"/farmers/{{farmer_id}}/{segment}"

    def list_rows(farmer_id: str) -> list[dict[str, Any]]:
        _require_farmer(farmer_id)
        return _rows(table, farmer_id)

    def create_row(farmer_id: str, body: model) -> dict[str, Any]:  # type: ignore[valid-type]
        _require_farmer(farmer_id)
        row = {"id": data.new_id(prefix), "farmer_id": farmer_id, **body.model_dump(mode="json")}
        return data.upsert_user_row(table, row)

    def replace_row(farmer_id: str, row_id: str, body: model) -> dict[str, Any]:  # type: ignore[valid-type]
        _require_farmer(farmer_id)
        existing = _find_row(table, farmer_id, row_id)
        existing.pop("source", None)
        row = {**existing, **body.model_dump(mode="json"), "id": row_id, "farmer_id": farmer_id}
        return data.upsert_user_row(table, row)

    def delete_row(farmer_id: str, row_id: str) -> dict[str, bool]:
        _require_farmer(farmer_id)
        return _delete(table, farmer_id, row_id)

    for fn, verb in ((list_rows, "list"), (create_row, "create"),
                     (replace_row, "replace"), (delete_row, "delete")):
        fn.__name__ = f"{verb}_{segment}"

    router.add_api_route(path, list_rows, methods=["GET"])
    router.add_api_route(path, create_row, methods=["POST"], status_code=201)
    router.add_api_route(path + "/{row_id}", replace_row, methods=["PUT"])
    router.add_api_route(path + "/{row_id}", delete_row, methods=["DELETE"])


for _segment, (_table, _model, _prefix) in COLLECTIONS.items():
    _register_collection(_segment, _table, _model, _prefix)


# --- buyer offers (FairPrice) ----------------------------------------------


def _user_offers(farmer_id: str) -> list[dict[str, Any]]:
    return [r for r in _rows("buyers", farmer_id) if r.get("source") == "user"]


@router.get("/farmers/{farmer_id}/offers")
def list_offers(farmer_id: str, crop: str | None = None) -> list[dict[str, Any]]:
    _require_farmer(farmer_id)
    offers = _user_offers(farmer_id)
    if crop is not None:
        offers = [o for o in offers if o.get("crop") == crop]
    return offers


@router.post("/farmers/{farmer_id}/offers", status_code=201)
def create_offer(farmer_id: str, body: OfferIn) -> dict[str, Any]:
    _require_farmer(farmer_id)
    row = {"id": data.new_id("offer"), "farmer_id": farmer_id, **body.model_dump(mode="json")}
    return data.upsert_user_row("buyers", row)


@router.delete("/farmers/{farmer_id}/offers/{offer_id}")
def delete_offer(farmer_id: str, offer_id: str) -> dict[str, bool]:
    _require_farmer(farmer_id)
    if not any(o.get("id") == offer_id for o in _user_offers(farmer_id)):
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    if not data.delete_row("buyers", offer_id):
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    return {"ok": True}


# --- reset -----------------------------------------------------------------


@router.post("/farmers/{farmer_id}/reset")
def reset(farmer_id: str) -> dict[str, bool]:
    _require_farmer(farmer_id)
    data.reset_user_data()
    return {"ok": True}
