from datetime import date
import json

from app import data
from app.models import CashflowMonth
from app.services import insights


def install_seed(monkeypatch, *, transactions=(), expenses=(), farmer=None, harvest=()):
    insights._MEMORY_CACHE.clear()
    monkeypatch.setattr(data, "get_transactions", lambda _farmer: list(transactions))
    monkeypatch.setattr(data, "get_upcoming_expenses", lambda _farmer: list(expenses))
    monkeypatch.setattr(data, "get_farmer", lambda _farmer: farmer or {"cash_on_hand_thb": 10_000, "savings_thb": 5_000})
    monkeypatch.setattr(insights, "_harvest_predictions", lambda _farmer: list(harvest))


def test_projection_uses_recurring_latest_due_expenses_and_harvest(monkeypatch):
    install_seed(
        monkeypatch,
        transactions=[
            {"date": "2025-10-05", "kind": "expense", "category": "food", "amount_thb": 4000, "recurring": "monthly"},
            {"date": "2025-11-05", "kind": "expense", "category": "food", "amount_thb": 4500, "recurring": "monthly"},
            {"date": "2025-11-08", "kind": "income", "category": "pension", "amount_thb": 2000, "recurring": "monthly"},
            {"date": "2025-11-09", "kind": "income", "category": "bonus", "amount_thb": 99_000, "recurring": "none"},
        ],
        expenses=[{"due_date": "2025-12-12", "amount_thb": 3000}],
        farmer={"cash_on_hand_thb": 10_000},
        harvest=[{"expected_harvest_date": "2026-01-09", "income_thb": {"expected": 20_000}}],
    )

    result = insights.project_cashflow("farmer", start_month=date(2025, 12, 1), months=3)

    assert [m.month for m in result] == ["2025-12", "2026-01", "2026-02"]
    assert [(m.income_thb, m.expenses_thb, m.balance_thb) for m in result] == [
        (2_000, 7_500, 4_500),
        (22_000, 4_500, 22_000),
        (2_000, 4_500, 19_500),
    ]


def test_yearly_recurring_transaction_only_projects_in_its_month(monkeypatch):
    install_seed(monkeypatch, transactions=[
        {"date": "2025-12-01", "kind": "income", "category": "subsidy", "amount_thb": 12_000, "recurring": "yearly"}
    ])
    result = insights.project_cashflow("farmer", start_month=date(2025, 12, 1), months=2)
    assert [m.income_thb for m in result] == [12_000, 0]


def test_monthly_buffer_uses_recurring_costs_not_one_off_school_fees(monkeypatch):
    install_seed(monkeypatch, transactions=[
        {"date": "2025-11-05", "kind": "expense", "category": "food", "amount_thb": 4_500, "recurring": "monthly"},
        {"date": "2025-11-12", "kind": "expense", "category": "fuel", "amount_thb": 1_800, "recurring": "monthly"},
        {"date": "2025-11-20", "kind": "expense", "category": "loan", "amount_thb": 2_500, "recurring": "monthly"},
    ], expenses=[{"due_date": "2026-02-05", "amount_thb": 18_000}])
    forecast = [CashflowMonth(month="2026-02", income_thb=0, expenses_thb=26_800, balance_thb=0)]
    assert insights._monthly_buffer("farmer", forecast) == 8_800


def test_six_month_forecast_includes_cumulative_starting_cash(monkeypatch):
    install_seed(monkeypatch, farmer={"cash_on_hand_thb": 8_200}, transactions=[
        {"date": "2025-11-01", "kind": "expense", "category": "food", "amount_thb": 4_500, "recurring": "monthly"}
    ])
    result = insights.project_cashflow("farmer", start_month=date(2025, 12, 1))
    assert len(result) == 6
    assert result[0].balance_thb == 3_700
    assert result[-1].balance_thb == 8_200 - 6 * 4_500


def test_affordability_yes_when_purchase_preserves_one_month_buffer(monkeypatch):
    install_seed(monkeypatch, farmer={"cash_on_hand_thb": 30_000, "savings_thb": 20_000})
    monkeypatch.setattr(insights, "project_cashflow", lambda _farmer: [
        CashflowMonth(month="2026-01", income_thb=10_000, expenses_thb=8_000, balance_thb=32_000)
    ])
    result = insights.check_affordability("farmer", "tractor", 35_000)
    assert result["verdict"] == "yes"
    assert result["best_month_to_buy"] == "2026-01"


def test_affordability_waits_until_a_projected_month_can_cover_cost(monkeypatch):
    install_seed(monkeypatch, farmer={"cash_on_hand_thb": 10_000, "savings_thb": 0})
    monkeypatch.setattr(insights, "project_cashflow", lambda _farmer: [
        CashflowMonth(month="2026-01", income_thb=5_000, expenses_thb=8_000, balance_thb=7_000),
        CashflowMonth(month="2026-02", income_thb=30_000, expenses_thb=8_000, balance_thb=29_000),
    ])
    result = insights.check_affordability("farmer", "tractor", 15_000)
    assert result["verdict"] == "wait"
    assert result["best_month_to_buy"] == "2026-02"


def test_affordability_no_when_cashflow_never_reaches_purchase_and_buffer(monkeypatch):
    install_seed(monkeypatch, farmer={"cash_on_hand_thb": 2_000, "savings_thb": 1_000})
    monkeypatch.setattr(insights, "project_cashflow", lambda _farmer: [
        CashflowMonth(month="2026-01", income_thb=1_000, expenses_thb=5_000, balance_thb=-2_000)
    ])
    result = insights.check_affordability("farmer", "tractor", 45_000)
    assert result["verdict"] == "no"
    assert result["best_month_to_buy"] is None


def test_llm_failure_returns_valid_local_cards_and_cache(monkeypatch, tmp_path):
    install_seed(monkeypatch, farmer={"cash_on_hand_thb": 8_200, "savings_thb": 15_000})
    monkeypatch.setattr(data, "get_market_prices", lambda: [])
    monkeypatch.setattr(insights, "project_cashflow", lambda _farmer: [
        CashflowMonth(month="2026-01", income_thb=0, expenses_thb=8_800, balance_thb=-600),
        CashflowMonth(month="2026-02", income_thb=0, expenses_thb=8_800, balance_thb=-9_400),
        CashflowMonth(month="2026-03", income_thb=0, expenses_thb=8_800, balance_thb=-18_200),
    ])
    monkeypatch.setattr(insights, "CACHE_PATH", tmp_path / "insights.json")
    monkeypatch.setattr(insights.llm, "complete", lambda *args, **kwargs: "{}")

    result = insights.get_insights("farmer")

    assert result["source"] == "cached"
    assert 3 <= len(result["cards"]) <= 5
    assert result["cards"][0]["title_th"]
    assert (tmp_path / "insights.json").exists()


def test_second_llm_failure_uses_last_good_cache(monkeypatch, tmp_path):
    install_seed(monkeypatch, farmer={"cash_on_hand_thb": 8_200, "savings_thb": 15_000})
    monkeypatch.setattr(data, "get_market_prices", lambda: [])
    monkeypatch.setattr(insights, "project_cashflow", lambda _farmer: [
        CashflowMonth(month="2026-01", income_thb=0, expenses_thb=8_800, balance_thb=-600),
        CashflowMonth(month="2026-02", income_thb=0, expenses_thb=8_800, balance_thb=-9_400),
        CashflowMonth(month="2026-03", income_thb=0, expenses_thb=8_800, balance_thb=-18_200),
    ])
    monkeypatch.setattr(insights, "CACHE_PATH", tmp_path / "insights.json")
    cards = [
        {"id": f"ok-{n}", "type": "savings", "priority": n, "title_th": "บันทึก", "body_th": "ข้อความ", "title_en": "Saved", "body_en": "Saved"}
        for n in (1, 2, 3)
    ]
    monkeypatch.setattr(insights.llm, "complete", lambda *args, **kwargs: json.dumps({"cards": cards}))
    good = insights.get_insights("farmer")
    assert good["source"] == "llm"

    monkeypatch.setattr(insights.llm, "complete", lambda *args, **kwargs: "broken")
    cached = insights.get_insights("farmer")
    assert cached["source"] == "cached"
    assert cached["cards"][0]["id"] == "ok-1"
