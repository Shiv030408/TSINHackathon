"""Data access: Supabase when configured, otherwise seed.json fallback."""

from __future__ import annotations

import json
import os
from functools import lru_cache
from pathlib import Path
from typing import Any

from dotenv import load_dotenv

# Same absolute-path loading as llm.py so cwd does not matter
_API_DIR = Path(__file__).resolve().parents[1]
_ROOT_DIR = _API_DIR.parent
load_dotenv(_API_DIR / ".env")
load_dotenv(_ROOT_DIR / ".env")
load_dotenv(_ROOT_DIR / ".env.example")

SEED_PATH = Path(__file__).with_name("seed.json")


def use_seed_json() -> bool:
    flag = os.getenv("USE_SEED_JSON", "true").lower()
    if flag in {"1", "true", "yes"}:
        return True
    # No Supabase credentials → always fall back
    if not os.getenv("SUPABASE_URL") or not os.getenv("SUPABASE_SERVICE_KEY"):
        return True
    return False


@lru_cache(maxsize=1)
def load_seed() -> dict[str, Any]:
    with SEED_PATH.open(encoding="utf-8") as f:
        return json.load(f)


def _supabase_table(table: str) -> list[dict[str, Any]]:
    """Minimal REST fetch against Supabase PostgREST. Returns [] on failure."""
    import httpx

    url = os.environ["SUPABASE_URL"].rstrip("/") + f"/rest/v1/{table}"
    headers = {
        "apikey": os.environ["SUPABASE_SERVICE_KEY"],
        "Authorization": f"Bearer {os.environ['SUPABASE_SERVICE_KEY']}",
    }
    try:
        with httpx.Client(timeout=8.0) as client:
            resp = client.get(url, headers=headers, params={"select": "*"})
            resp.raise_for_status()
            data = resp.json()
            return data if isinstance(data, list) else []
    except Exception:
        return []


def get_table(table: str) -> list[dict[str, Any]]:
    if use_seed_json():
        return list(load_seed().get(table, []))
    rows = _supabase_table(table)
    if not rows:
        return list(load_seed().get(table, []))
    return rows


def get_farmer(farmer_id: str) -> dict[str, Any] | None:
    for row in get_table("farmers"):
        if row.get("id") == farmer_id:
            return row
    return None


def get_plots(farmer_id: str) -> list[dict[str, Any]]:
    return [p for p in get_table("plots") if p.get("farmer_id") == farmer_id]


def get_assets(farmer_id: str) -> list[dict[str, Any]]:
    return [a for a in get_table("assets") if a.get("farmer_id") == farmer_id]


def get_transactions(farmer_id: str) -> list[dict[str, Any]]:
    return [t for t in get_table("transactions") if t.get("farmer_id") == farmer_id]


def get_upcoming_expenses(farmer_id: str) -> list[dict[str, Any]]:
    return [e for e in get_table("upcoming_expenses") if e.get("farmer_id") == farmer_id]


def get_buyers(crop: str | None = None) -> list[dict[str, Any]]:
    buyers = get_table("buyers")
    if crop is None:
        return buyers
    return [b for b in buyers if b.get("crop") == crop]


def get_market_prices(crop: str | None = None) -> list[dict[str, Any]]:
    prices = get_table("market_prices")
    if crop is None:
        return prices
    return [p for p in prices if p.get("crop") == crop]
