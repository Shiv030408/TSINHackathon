"""Data access: Supabase when configured, otherwise seed.json fallback."""

from __future__ import annotations

import json
import logging
import os
import secrets
import tempfile
import threading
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


def _base_table(table: str) -> list[dict[str, Any]]:
    """Seed / Supabase rows only (no user edits). Callers must not mutate them."""
    if use_seed_json():
        return list(load_seed().get(table, []))
    rows = _supabase_table(table)
    if not rows:
        return list(load_seed().get(table, []))
    return rows


# ---------------------------------------------------------------------------
# User-edits overlay (farmer-entered data, see shared/contracts.md "User data").
#
# Stored as JSON: {"tables": {<table>: {"overrides": {id: row},
#                                       "deleted": [id, ...],
#                                       "created": [row, ...]}}}
# get_table() applies it on top of the seed/Supabase rows: overridden rows are
# replaced by id (PUT on a seed row), tombstoned ids are hidden (DELETE on a
# seed row), user-created rows are appended. Every returned row is a copy with
# "source": "seed" | "user" (origin of the row; an edited seed row stays "seed").
# ---------------------------------------------------------------------------

USERDATA_PATH = Path(__file__).with_name("cache") / "userdata.json"
_userdata_path_override: Path | None = None
_overlay_lock = threading.RLock()
_overlay: dict[str, Any] | None = None
_overlay_loaded_from: Path | None = None

log = logging.getLogger(__name__)


def userdata_path() -> Path:
    """Overlay file: set_userdata_path() > USERDATA_PATH env var > api/app/cache/userdata.json."""
    if _userdata_path_override is not None:
        return _userdata_path_override
    env = os.getenv("USERDATA_PATH")
    return Path(env) if env else USERDATA_PATH


def set_userdata_path(path: str | Path | None) -> None:
    """Point the overlay at another file (tests); None restores the default."""
    global _userdata_path_override, _overlay, _overlay_loaded_from
    with _overlay_lock:
        _userdata_path_override = Path(path) if path is not None else None
        _overlay = None
        _overlay_loaded_from = None


def _empty_overlay() -> dict[str, Any]:
    return {"tables": {}}


def _load_overlay() -> dict[str, Any]:
    """Lazy-load the overlay (caller holds the lock). Missing/corrupt file → empty."""
    global _overlay, _overlay_loaded_from
    path = userdata_path()
    if _overlay is not None and _overlay_loaded_from == path:
        return _overlay
    overlay = _empty_overlay()
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(raw, dict) and isinstance(raw.get("tables"), dict):
            overlay = raw
    except FileNotFoundError:
        pass
    except (OSError, ValueError) as exc:
        log.warning("Ignoring unreadable user data file %s: %s", path, exc)
    _overlay, _overlay_loaded_from = overlay, path
    return overlay


def _save_overlay(overlay: dict[str, Any]) -> None:
    """Atomic write (temp file + os.replace). Caller holds the lock."""
    path = userdata_path()
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp = tempfile.mkstemp(prefix=".userdata-", suffix=".tmp", dir=str(path.parent))
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                json.dump(overlay, f, ensure_ascii=False, indent=2)
                f.flush()
                os.fsync(f.fileno())
            os.replace(tmp, path)
        except BaseException:
            try:
                os.unlink(tmp)
            except OSError:
                pass
            raise
    except OSError as exc:
        # Edits stay in memory for this process; never fail the request on disk errors.
        log.warning("Could not persist user data to %s: %s", path, exc)


def _table_overlay(overlay: dict[str, Any], table: str) -> dict[str, Any]:
    entry = overlay["tables"].setdefault(table, {})
    entry.setdefault("overrides", {})
    entry.setdefault("deleted", [])
    entry.setdefault("created", [])
    return entry


def _after_write() -> None:
    """Drop derived caches so every screen sees the new numbers."""
    try:
        from app.services import insights  # lazy: insights imports this module

        insights.invalidate_cache()
    except Exception as exc:  # cache invalidation must never fail a write
        log.warning("Insights cache invalidation failed: %s", exc)


def new_id(prefix: str) -> str:
    """Server-side id for a user row, e.g. new_id("plot") -> "user-plot-1a2b3c4d"."""
    return f"user-{prefix}-{secrets.token_hex(4)}"


def get_table(table: str) -> list[dict[str, Any]]:
    base = _base_table(table)
    with _overlay_lock:
        entry = _load_overlay()["tables"].get(table) or {}
        overrides = dict(entry.get("overrides") or {})
        deleted = set(entry.get("deleted") or [])
        created = list(entry.get("created") or [])
    rows: list[dict[str, Any]] = []
    for row in base:
        row_id = row.get("id")
        if row_id is not None and row_id in deleted:
            continue
        source_row = overrides.get(row_id, row) if row_id is not None else row
        rows.append({**source_row, "source": "seed"})
    rows.extend({**row, "source": "user"} for row in created)
    return rows


def upsert_user_row(table: str, row: dict[str, Any]) -> dict[str, Any]:
    """Create or replace a row by id. Seed ids are stored as overrides; others as user rows."""
    row = {k: v for k, v in row.items() if k != "source"}
    if not row.get("id"):
        raise ValueError("row_id_required")
    row_id = row["id"]
    base_ids = {r.get("id") for r in _base_table(table)}
    with _overlay_lock:
        overlay = _load_overlay()
        entry = _table_overlay(overlay, table)
        created = entry["created"]
        idx = next((i for i, r in enumerate(created) if r.get("id") == row_id), None)
        if idx is not None:
            created[idx] = row
            source = "user"
        elif row_id in base_ids:
            entry["overrides"][row_id] = row
            if row_id in entry["deleted"]:
                entry["deleted"].remove(row_id)
            source = "seed"
        else:
            created.append(row)
            source = "user"
        _save_overlay(overlay)
    _after_write()
    return {**row, "source": source}


def delete_row(table: str, row_id: str) -> bool:
    """Remove a user row, or tombstone a seed row. False if the id is unknown."""
    base_ids = {r.get("id") for r in _base_table(table)}
    with _overlay_lock:
        overlay = _load_overlay()
        entry = _table_overlay(overlay, table)
        created = entry["created"]
        idx = next((i for i, r in enumerate(created) if r.get("id") == row_id), None)
        if idx is not None:
            created.pop(idx)
        elif row_id in base_ids and row_id not in entry["deleted"]:
            entry["deleted"].append(row_id)
            entry["overrides"].pop(row_id, None)
        else:
            return False
        _save_overlay(overlay)
    _after_write()
    return True


def update_farmer(farmer_id: str, fields: dict[str, Any]) -> dict[str, Any] | None:
    """Merge profile/money fields into the farmer row. None if the farmer is unknown."""
    farmer = get_farmer(farmer_id)
    if farmer is None:
        return None
    updated = {**farmer, **fields, "id": farmer_id}
    return upsert_user_row("farmers", updated)


def reset_user_data() -> None:
    """Forget every user edit (back to the seed demo)."""
    global _overlay, _overlay_loaded_from
    with _overlay_lock:
        overlay = _empty_overlay()
        _save_overlay(overlay)
        _overlay, _overlay_loaded_from = overlay, userdata_path()
    _after_write()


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
    """Seed buyers plus the farmer's own offers (user rows carry farmer_id).

    A user offer has no English name of its own, so ``name_en`` = its ``name``
    (FairPrice fills ``buyer_name_en`` from it).
    """
    buyers = [
        {**b, "name_en": b.get("name_en") or b.get("name")} if b.get("source") == "user" else b
        for b in get_table("buyers")
    ]
    if crop is None:
        return buyers
    return [b for b in buyers if b.get("crop") == crop]


def get_market_prices(crop: str | None = None) -> list[dict[str, Any]]:
    prices = get_table("market_prices")
    if crop is None:
        return prices
    return [p for p in prices if p.get("crop") == crop]
