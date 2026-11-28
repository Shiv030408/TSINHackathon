"""Sell-timing and cash-warning cards (real-price follow-up to T2 insights)."""

from app.services import insights


def _facts(**over):
    base = {
        "cashflow_6m": [], "lowest_balance_month": "2025-12", "lowest_balance_thb": -600,
        "available_cash_and_savings_thb": 23200, "next_large_expense": None,
        "monthly_buffer_thb": 8800, "suggested_monthly_saving_thb": 1800,
        "harvest_sales": [
            {"crop": "jasmine_rice", "name_th": "ข้าวหอมมะลิ", "name_en": "Jasmine rice",
             "harvest_date": "2026-01-15", "price_thb_per_kg": 15.5, "income_expected_thb": 102300,
             "income_low_thb": 82187, "income_high_thb": 124097, "storable": True},
            {"crop": "cassava", "name_th": "มันสำปะหลัง", "name_en": "Cassava",
             "harvest_date": "2026-06-20", "price_thb_per_kg": 2.25, "income_expected_thb": 63000,
             "income_low_thb": 45696, "income_high_thb": 83076, "storable": False},
        ],
    }
    base.update(over)
    return base


def test_sell_cards_use_crop_names_harvest_month_and_income():
    cards = {c.id: c for c in insights._template_cards(_facts())}
    rice, cassava = cards["sell-jasmine_rice"], cards["sell-cassava"]
    assert "jasmine rice" in rice.title_en and "2026-01" in rice.title_en
    assert "ข้าวหอมมะลิ" in rice.title_th and "jasmine_rice" not in rice.title_th
    assert rice.amount_thb == 102300                      # money, not a per-kg price
    assert "spoil" in cassava.body_en and "2026-06" in cassava.title_en


def test_negative_cash_shows_the_shortfall_not_zero():
    low = next(c for c in insights._template_cards(_facts()) if c.id == "cashflow-low")
    assert low.amount_thb == 600 and "short by ฿600" in low.title_en


def test_sell_month_is_never_before_harvest():
    from app.services import harvest

    for sale in insights._harvest_sale_facts("demo-somchai"):
        preds = {p["crop"]: p for p in harvest.predict("demo-somchai")}
        assert sale["harvest_date"] == preds[sale["crop"]]["expected_harvest_date"]


def test_old_cache_versions_are_ignored(tmp_path, monkeypatch):
    path = tmp_path / "insights.json"
    path.write_text('{"farmer_id": "demo-somchai", "cards": []}', encoding="utf-8")
    monkeypatch.setattr(insights, "CACHE_PATH", path)
    monkeypatch.setattr(insights, "_MEMORY_CACHE", {})
    assert insights._read_cache("demo-somchai", {"next_large_expense": None}) is None
