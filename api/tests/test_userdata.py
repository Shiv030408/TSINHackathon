"""User-data overlay + write endpoints (shared/contracts.md "User data")."""

from __future__ import annotations

import json

import pytest
from fastapi.testclient import TestClient

from app import data, llm
from app.main import app
from app.services import insights

FID = "demo-somchai"
client = TestClient(app)


@pytest.fixture(autouse=True)
def isolated_userdata(tmp_path, monkeypatch):
    """Fresh overlay file + insights cache per test; LLM always 'down' (template path)."""
    data.set_userdata_path(tmp_path / "userdata.json")
    monkeypatch.setattr(insights, "CACHE_PATH", tmp_path / "insights.json")
    insights._MEMORY_CACHE.clear()

    def no_llm(*_args, **_kwargs):
        raise RuntimeError("llm disabled in tests")

    monkeypatch.setattr(llm, "complete", no_llm)
    yield tmp_path
    data.set_userdata_path(None)
    insights._MEMORY_CACHE.clear()


def _harvest() -> dict[str, dict]:
    resp = client.get(f"/harvest/{FID}")
    assert resp.status_code == 200
    return {p["plot_id"]: p for p in resp.json()}


def _cashflow() -> dict[str, dict]:
    resp = client.get(f"/insights/{FID}")
    assert resp.status_code == 200
    return {m["month"]: m for m in resp.json()["cashflow_6m"]}


# --- profile ---------------------------------------------------------------


def test_patch_summary_updates_summary_and_net_worth():
    before_nw = client.get(f"/assets/{FID}").json()["net_worth_thb"]
    before = client.get(f"/farmers/{FID}/summary").json()

    resp = client.patch(f"/farmers/{FID}/summary", json={"cash_on_hand_thb": before["cash_on_hand_thb"] + 10_000})
    assert resp.status_code == 200
    assert resp.json()["cash_on_hand_thb"] == before["cash_on_hand_thb"] + 10_000
    assert resp.json()["name"] == before["name"]  # untouched fields kept

    assert client.get(f"/farmers/{FID}/summary").json()["cash_on_hand_thb"] == before["cash_on_hand_thb"] + 10_000
    assert client.get(f"/assets/{FID}").json()["net_worth_thb"] == before_nw + 10_000
    assert data.get_farmer(FID)["source"] == "seed"


def test_patch_summary_validation_and_unknown_farmer():
    assert client.patch(f"/farmers/{FID}/summary", json={"household_size": 0}).status_code == 422
    assert client.patch(f"/farmers/{FID}/summary", json={"savings_thb": -1}).status_code == 422
    assert client.patch(f"/farmers/{FID}/summary", json={"name": "  "}).status_code == 422
    assert client.patch("/farmers/nobody/summary", json={"savings_thb": 1}).status_code == 404


# --- plots -------------------------------------------------------------------


def test_post_plot_adds_harvest_prediction():
    before = _harvest()
    resp = client.post(f"/farmers/{FID}/plots", json={
        "crop": "jasmine_rice", "area_rai": 5, "planted_on": "2025-10-01", "condition": "good",
    })
    assert resp.status_code == 201
    row = resp.json()
    assert row["id"].startswith("user-plot-") and len(row["id"]) == len("user-plot-") + 8
    assert row["farmer_id"] == FID and row["source"] == "user"
    assert row["planted_on"] == "2025-10-01"

    plots = client.get(f"/farmers/{FID}/plots").json()
    assert row["id"] in {p["id"] for p in plots}
    assert all(p["source"] in {"seed", "user"} for p in plots)

    after = _harvest()
    assert len(after) == len(before) + 1
    assert after[row["id"]]["yield_kg"]["expected"] == 2200  # 5 rai * 400 * 1.1


def test_put_delete_seed_plot_and_reset():
    seed = _harvest()["plot-rice-1"]
    resp = client.put(f"/farmers/{FID}/plots/plot-rice-1", json={
        "crop": "jasmine_rice", "area_rai": 10, "planted_on": "2025-09-17", "condition": "good",
    })
    assert resp.status_code == 200
    assert resp.json()["area_rai"] == 10 and resp.json()["source"] == "seed"
    edited = _harvest()["plot-rice-1"]
    assert edited["yield_kg"]["expected"] != seed["yield_kg"]["expected"]
    assert edited["yield_kg"]["expected"] == 4400

    assert client.delete(f"/farmers/{FID}/plots/plot-rice-1").json() == {"ok": True}
    assert "plot-rice-1" not in _harvest()
    assert "plot-rice-1" not in {p["id"] for p in client.get(f"/farmers/{FID}/plots").json()}
    assert client.delete(f"/farmers/{FID}/plots/plot-rice-1").status_code == 404

    assert client.post(f"/farmers/{FID}/reset").json() == {"ok": True}
    restored = _harvest()
    assert restored["plot-rice-1"]["yield_kg"]["expected"] == seed["yield_kg"]["expected"]


def test_put_and_delete_user_row():
    row = client.post(f"/farmers/{FID}/plots", json={
        "crop": "cassava", "area_rai": 2, "planted_on": "2025-09-01", "condition": "poor",
    }).json()
    resp = client.put(f"/farmers/{FID}/plots/{row['id']}", json={
        "crop": "cassava", "area_rai": 3, "planted_on": "2025-09-01", "condition": "average",
    })
    assert resp.status_code == 200 and resp.json()["area_rai"] == 3 and resp.json()["source"] == "user"
    assert client.delete(f"/farmers/{FID}/plots/{row['id']}").json() == {"ok": True}
    assert row["id"] not in _harvest()


def test_overlay_persists_to_file_and_reloads(isolated_userdata):
    row = client.post(f"/farmers/{FID}/plots", json={
        "crop": "sugarcane", "area_rai": 1.5, "planted_on": "2025-07-01", "condition": "good",
    }).json()
    path = isolated_userdata / "userdata.json"
    stored = json.loads(path.read_text(encoding="utf-8"))
    assert stored["tables"]["plots"]["created"][0]["id"] == row["id"]
    assert "source" not in stored["tables"]["plots"]["created"][0]
    # Simulate a restart: drop the in-memory copy and lazy-load again.
    data.set_userdata_path(path)
    assert row["id"] in {p["id"] for p in data.get_plots(FID)}


def test_corrupt_or_missing_file_is_tolerated(isolated_userdata):
    path = isolated_userdata / "userdata.json"
    path.write_text("{not json", encoding="utf-8")
    data.set_userdata_path(path)
    assert len(data.get_plots(FID)) == 2
    assert client.post(f"/farmers/{FID}/plots", json={
        "crop": "cassava", "area_rai": 1, "planted_on": "2025-09-01", "condition": "good",
    }).status_code == 201
    assert len(data.get_plots(FID)) == 3


def test_seed_cache_not_mutated():
    client.put(f"/farmers/{FID}/plots/plot-rice-1", json={
        "crop": "jasmine_rice", "area_rai": 1, "planted_on": "2025-09-17", "condition": "poor",
    })
    seed_row = next(p for p in data.load_seed()["plots"] if p["id"] == "plot-rice-1")
    assert seed_row["area_rai"] == 15 and "source" not in seed_row


# --- assets ------------------------------------------------------------------


def test_assets_crud_and_default_life():
    before = client.get(f"/assets/{FID}").json()["total_value_thb"]
    resp = client.post(f"/farmers/{FID}/assets", json={
        "type": "livestock", "name": "แพะ", "quantity": 4, "unit_value_thb": 3000, "purchase_year": 2024,
    })
    assert resp.status_code == 201
    row = resp.json()
    assert row["id"].startswith("user-asset-") and row["useful_life_years"] == 30
    assert client.get(f"/assets/{FID}").json()["total_value_thb"] == before + 12_000

    assert client.post(f"/farmers/{FID}/assets", json={
        "type": "equipment", "name": "ปั๊ม", "quantity": 1, "unit_value_thb": 5000, "purchase_year": 2024,
    }).status_code == 422
    assert client.post(f"/farmers/{FID}/assets", json={
        "type": "land", "name": "นา", "quantity": 1, "unit_value_thb": 5000, "purchase_year": 1900,
    }).status_code == 422


# --- transactions & bills → insights -------------------------------------------


def test_transactions_and_expenses_change_cashflow():
    before = _cashflow()
    first, second = sorted(before)[:2]
    t = client.post(f"/farmers/{FID}/transactions", json={
        "date": "2025-06-01", "kind": "expense", "category": "phone", "amount_thb": 1000, "recurring": "monthly",
    })
    assert t.status_code == 201 and t.json()["id"].startswith("user-txn-")
    e = client.post(f"/farmers/{FID}/expenses", json={
        "due_date": f"{first}-15", "label": "ค่าซ่อมรถ", "amount_thb": 2500,
    })
    assert e.status_code == 201 and e.json()["id"].startswith("user-exp-")
    assert e.json()["label_en"] is None

    after = _cashflow()
    assert sorted(after) == sorted(before)
    assert after[first]["expenses_thb"] == before[first]["expenses_thb"] + 3500
    assert after[second]["expenses_thb"] == before[second]["expenses_thb"] + 1000

    assert any(r["id"] == e.json()["id"] for r in client.get(f"/farmers/{FID}/expenses").json())
    assert any(r["id"] == t.json()["id"] for r in client.get(f"/farmers/{FID}/transactions").json())


def test_write_invalidates_insights_cache():
    client.get(f"/insights/{FID}")
    assert FID in insights._MEMORY_CACHE
    assert insights.CACHE_PATH.exists()

    client.patch(f"/farmers/{FID}/summary", json={"savings_thb": 1})
    assert insights._MEMORY_CACHE == {}
    assert not insights.CACHE_PATH.exists()


# --- offers → FairPrice ---------------------------------------------------------


def test_offer_ranks_first_in_fairprice_and_delete_removes_it():
    resp = client.post(f"/farmers/{FID}/offers", json={
        "name": "โรงสีลุงดำ", "crop": "jasmine_rice", "offer_thb_per_kg": 16, "distance_km": 5,
        "days_to_payment": 3,
    })
    assert resp.status_code == 201
    offer = resp.json()
    assert offer["id"].startswith("user-offer-") and offer["source"] == "user"
    assert offer["type"] == "middleman" and offer["commission_pct"] == 0 and offer["fixed_fees_thb"] == 0

    listed = client.get(f"/farmers/{FID}/offers", params={"crop": "jasmine_rice"}).json()
    assert [o["id"] for o in listed] == [offer["id"]]
    assert client.get(f"/farmers/{FID}/offers", params={"crop": "cassava"}).json() == []

    result = client.post("/fairprice/compare", json={"crop": "jasmine_rice", "quantity_kg": 5000}).json()
    top = result["offers"][0]
    assert result["best_buyer_id"] == offer["id"] and top["rank"] == 1
    assert top["buyer_name"] == "โรงสีลุงดำ" and top["buyer_name_en"] == "โรงสีลุงดำ"
    assert len(result["offers"]) == 5

    assert client.delete(f"/farmers/{FID}/offers/{offer['id']}").json() == {"ok": True}
    result = client.post("/fairprice/compare", json={"crop": "jasmine_rice", "quantity_kg": 5000}).json()
    assert offer["id"] not in {o["buyer_id"] for o in result["offers"]}
    assert client.get(f"/farmers/{FID}/offers").json() == []


def test_seed_buyer_cannot_be_deleted_via_offers():
    assert client.delete(f"/farmers/{FID}/offers/buyer-mill-bangkok").status_code == 404
    assert len(data.get_buyers("jasmine_rice")) == 4


# --- validation / errors ---------------------------------------------------------


@pytest.mark.parametrize("path,body", [
    ("plots", {"crop": "jasmine_rice", "area_rai": 0, "planted_on": "2025-10-01", "condition": "good"}),
    ("plots", {"crop": "jasmine_rice", "area_rai": -2, "planted_on": "2025-10-01", "condition": "good"}),
    ("plots", {"crop": "durian", "area_rai": 1, "planted_on": "2025-10-01", "condition": "good"}),
    ("plots", {"crop": "cassava", "area_rai": 1, "planted_on": "2025-13-01", "condition": "good"}),
    ("plots", {"crop": "cassava", "area_rai": 1, "condition": "good"}),
    ("assets", {"type": "land", "name": "นา", "quantity": 1, "unit_value_thb": -5, "purchase_year": 2020}),
    ("transactions", {"date": "2025-10-01", "kind": "expense", "category": "x", "amount_thb": -10, "recurring": "none"}),
    ("transactions", {"date": "2025-10-01", "kind": "expense", "category": "x", "amount_thb": 0, "recurring": "none"}),
    ("expenses", {"due_date": "2026-01-01", "label": "x", "amount_thb": -1}),
    ("offers", {"name": "x", "crop": "jasmine_rice", "offer_thb_per_kg": 0, "distance_km": 1}),
    ("offers", {"name": "x", "crop": "jasmine_rice", "offer_thb_per_kg": 10, "distance_km": 1, "commission_pct": 101}),
])
def test_validation_errors_are_422(path, body):
    assert client.post(f"/farmers/{FID}/{path}", json=body).status_code == 422


def test_unknown_row_and_farmer_are_404():
    body = {"crop": "cassava", "area_rai": 1, "planted_on": "2025-09-01", "condition": "good"}
    for verb in ("put", "delete"):
        kwargs = {"json": body} if verb == "put" else {}
        resp = getattr(client, verb)(f"/farmers/{FID}/plots/nope", **kwargs)
        assert resp.status_code == 404 and resp.json() == {"detail": "NOT_FOUND"}
    assert client.delete(f"/farmers/{FID}/offers/user-offer-00000000").json() == {"detail": "NOT_FOUND"}
    assert client.get("/farmers/nobody/plots").status_code == 404
    assert client.post("/farmers/nobody/plots", json=body).status_code == 404
    assert client.post("/farmers/nobody/reset").status_code == 404
