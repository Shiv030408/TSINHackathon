#!/usr/bin/env python3
"""
AI Financial Insights for Farmers
---------------------------------
Analyses harvest forecasts, assets, income, expenses and market prices and
produces personalised, plain-English financial recommendations:
  * when to sell (and how much to hold back)
  * how much to save
  * whether new equipment is affordable (and how best to pay for it)
  * how to prepare for upcoming expenses
  * 12-month income / cost / cash-flow plan with scenarios

Pure Python 3.9+ (no third-party packages needed).

Usage:
    python farm_financial_insights.py --sample            # run with built-in demo farm
    python farm_financial_insights.py --export farm.json  # write an editable template
    python farm_financial_insights.py --data farm.json    # analyse your own data
    python farm_financial_insights.py --interactive       # answer prompts to build a profile
    python farm_financial_insights.py --data farm.json --month 3 --currency "£"
"""
from __future__ import annotations

import argparse
import json
import statistics
import sys
from dataclasses import dataclass, field, asdict
from datetime import date
from typing import List, Dict, Optional

MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
          "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


# --------------------------------------------------------------------------
# Data model
# --------------------------------------------------------------------------
@dataclass
class Crop:
    name: str
    area_ha: float
    expected_yield_t_per_ha: float
    harvest_month: int                       # 1-12
    current_price_per_t: float
    # Typical average market price for each calendar month (12 numbers, Jan..Dec)
    monthly_price_history: List[float] = field(default_factory=list)
    storage_cost_per_t_month: float = 0.0    # cost to hold grain/produce
    cost_per_ha: float = 0.0                 # growing cost (seed, fertiliser, spray...)
    perishable: bool = False                 # perishable crops should not be held
    max_storage_months: int = 6

    @property
    def expected_output_t(self) -> float:
        return self.area_ha * self.expected_yield_t_per_ha


@dataclass
class Asset:
    name: str
    value: float
    kind: str = "equipment"                  # equipment | land | livestock | cash | other
    liquid: bool = False


@dataclass
class CashItem:
    name: str
    amount: float
    month: int = 0                           # 1-12 for one-off; 0 = every month
    essential: bool = True                   # expenses only


@dataclass
class Loan:
    name: str
    balance: float
    monthly_payment: float
    interest_rate_pct: float = 0.0


@dataclass
class EquipmentWish:
    name: str
    cost: float
    expected_annual_benefit: float           # savings / extra income per year
    useful_life_years: int = 10
    finance_rate_pct: float = 7.5
    finance_years: int = 5


@dataclass
class Farm:
    name: str
    cash_on_hand: float
    crops: List[Crop]
    assets: List[Asset]
    income: List[CashItem]                   # non-crop income (livestock, subsidies, off-farm)
    expenses: List[CashItem]                 # running costs
    loans: List[Loan] = field(default_factory=list)
    equipment_wish: Optional[EquipmentWish] = None
    household_monthly_need: float = 0.0


# --------------------------------------------------------------------------
# Demo data
# --------------------------------------------------------------------------
def sample_farm() -> Farm:
    return Farm(
        name="Green Valley Farm",
        cash_on_hand=18000,
        household_monthly_need=2200,
        crops=[
            Crop("Wheat", 60, 8.0, 8, 188,
                 [215, 218, 222, 225, 228, 224, 205, 188, 190, 196, 204, 210],
                 storage_cost_per_t_month=1.8, cost_per_ha=720),
            Crop("Oilseed rape", 25, 3.6, 7, 405,
                 [440, 445, 450, 452, 448, 430, 405, 410, 418, 425, 432, 438],
                 storage_cost_per_t_month=2.2, cost_per_ha=640),
            Crop("Potatoes", 8, 42.0, 9, 165,
                 [210, 215, 220, 215, 200, 190, 175, 170, 165, 170, 185, 200],
                 storage_cost_per_t_month=6.5, cost_per_ha=4200,
                 perishable=False, max_storage_months=5),
        ],
        assets=[
            Asset("Tractor (2015)", 38000, "equipment"),
            Asset("Combine share", 22000, "equipment"),
            Asset("Land (owned 40ha)", 520000, "land"),
            Asset("Dairy/beef stock", 31000, "livestock", liquid=True),
            Asset("Savings account", 6000, "cash", liquid=True),
        ],
        income=[
            CashItem("Basic payment / subsidy", 4500, 11, False),
            CashItem("Beef cattle sales", 6200, 4, False),
            CashItem("Contracting work", 900, 0, False),
        ],
        expenses=[
            CashItem("Fuel", 650, 0),
            CashItem("Labour", 1900, 0),
            CashItem("Insurance", 2400, 2),
            CashItem("Fertiliser (spring)", 9800, 3),
            CashItem("Seed & chemicals (autumn)", 12500, 9),
            CashItem("Machinery repairs", 800, 0),
            CashItem("Rent", 5200, 10),
            CashItem("Accountancy & admin", 250, 0),
            CashItem("Land tax / rates", 1800, 4),
            CashItem("Holiday", 1500, 7, False),
        ],
        loans=[Loan("Machinery loan", 24000, 520, 6.5),
               Loan("Overdraft facility", 3000, 0, 9.0)],
        equipment_wish=EquipmentWish("New seed drill", 32000, 5800, 12, 7.5, 5),
    )


# --------------------------------------------------------------------------
# Helpers
# --------------------------------------------------------------------------
class Money:
    symbol = "£"

    @classmethod
    def f(cls, x: float) -> str:
        sign = "-" if x < 0 else ""
        return f"{sign}{cls.symbol}{abs(x):,.0f}"


def month_idx(start: int, offset: int) -> int:
    return (start - 1 + offset) % 12 + 1


def monthly_amount(item: CashItem, month: int) -> float:
    return item.amount if item.month in (0, month) else 0.0


def pmt(principal: float, annual_rate_pct: float, years: int) -> float:
    r = annual_rate_pct / 100 / 12
    n = years * 12
    if r == 0:
        return principal / n
    return principal * r / (1 - (1 + r) ** -n)


def months_until(start: int, target: int) -> int:
    return (target - start) % 12


# --------------------------------------------------------------------------
# Analysis engine
# --------------------------------------------------------------------------
@dataclass
class SalePlan:
    crop: Crop
    output_t: float
    best_month: int
    sell_now_fraction: float
    hold_fraction: float
    net_gain_pct: float
    price_percentile: float
    trend: str
    reasoning: str
    scenario_revenue: Dict[str, float]


class FinancialAdvisor:
    def __init__(self, farm: Farm, start_month: int):
        self.farm = farm
        self.start = start_month

    # ---- 1. Harvest forecasts + market timing ---------------------------
    def analyse_crop(self, crop: Crop) -> SalePlan:
        output = crop.expected_output_t
        hist = crop.monthly_price_history
        base_rev = output * crop.current_price_per_t
        scen = {
            "Pessimistic (-20% yield, -10% price)": output * 0.8 * crop.current_price_per_t * 0.9,
            "Expected": base_rev,
            "Optimistic (+10% yield, +10% price)": output * 1.1 * crop.current_price_per_t * 1.1,
        }

        if len(hist) != 12 or crop.perishable:
            reason = ("Perishable or no price history - sell at harvest to avoid spoilage and storage risk."
                      if crop.perishable else
                      "No 12-month price history supplied, so selling at harvest is the safe default.")
            return SalePlan(crop, output, crop.harvest_month, 1.0, 0.0, 0.0, 0.5, "unknown", reason, scen)

        # Seasonal price forecast relative to harvest-month price
        h = crop.harvest_month
        base = hist[h - 1]
        best_net, best_m = 0.0, h
        for k in range(1, crop.max_storage_months + 1):
            m = month_idx(h, k)
            expected = crop.current_price_per_t * hist[m - 1] / base
            net = expected - crop.current_price_per_t - crop.storage_cost_per_t_month * k
            if net > best_net:
                best_net, best_m = net, m
        gain_pct = best_net / crop.current_price_per_t * 100

        pct = sum(1 for p in hist if p <= crop.current_price_per_t) / 12
        first, last = statistics.mean(hist[:6]), statistics.mean(hist[6:])
        trend = "rising" if last > first * 1.03 else "falling" if last < first * 0.97 else "flat"

        # Decide how much to hold back
        if gain_pct < 3:
            hold = 0.0
        elif gain_pct < 8:
            hold = 0.4
        else:
            hold = 0.65
        if pct < 0.25 and hold:                 # price is historically low -> hold a bit more
            hold = min(0.8, hold + 0.1)
        if pct > 0.8:                           # price is historically high -> sell more now
            hold = max(0.0, hold - 0.25)

        if hold == 0:
            reason = (f"Prices are not expected to beat storage costs after harvest "
                      f"(best net gain {gain_pct:.1f}%). Sell at harvest.")
        else:
            reason = (f"Seasonal prices typically peak around {MONTHS[best_m-1]}; after storage costs "
                      f"holding could add ~{gain_pct:.1f}% per tonne. Today's price is at or above only "
                      f"{pct*100:.0f}% of the year's typical monthly prices. Hold {hold*100:.0f}% and sell the rest at "
                      f"harvest to cover bills.")
        return SalePlan(crop, output, best_m, 1 - hold, hold, gain_pct, pct, trend, reason, scen)

    # ---- 2. Cash-flow projection ---------------------------------------
    def cashflow(self, plans: List[SalePlan], months: int = 12, yield_factor: float = 1.0,
                 price_factor: float = 1.0, extra_expense: float = 0.0, extra_month: int = 0,
                 override_hold: Optional[float] = None):
        f = self.farm
        bal = f.cash_on_hand
        rows = []
        for i in range(months):
            m = month_idx(self.start, i)
            inc_crop = 0.0
            for p in plans:
                c = p.crop
                out = p.output_t * yield_factor
                hold = p.hold_fraction if override_hold is None else override_hold * (p.hold_fraction > 0)
                if m == c.harvest_month:
                    inc_crop += out * (1 - hold) * c.current_price_per_t * price_factor
                if hold > 0 and m == p.best_month:
                    price = c.current_price_per_t * c.monthly_price_history[m - 1] / \
                        c.monthly_price_history[c.harvest_month - 1]
                    k = months_until(c.harvest_month, m) or 12
                    inc_crop += out * hold * (price * price_factor - c.storage_cost_per_t_month * k)
            inc_other = sum(monthly_amount(x, m) for x in f.income)
            exp_run = sum(monthly_amount(x, m) for x in f.expenses)
            exp_loan = sum(l.monthly_payment for l in f.loans)
            exp_house = f.household_monthly_need
            exp_extra = extra_expense if (extra_month == m) else 0.0
            net = inc_crop + inc_other - exp_run - exp_loan - exp_house - exp_extra
            bal += net
            rows.append(dict(month=m, crop=inc_crop, other=inc_other,
                             costs=exp_run + exp_loan + exp_house + exp_extra,
                             net=net, balance=bal))
        return rows

    # ---- 3. Savings -----------------------------------------------------
    def savings_advice(self, rows, plans):
        f = self.farm
        essential_run = sum(x.amount * (12 if x.month == 0 else 1) for x in f.expenses if x.essential) / 12
        debt = sum(l.monthly_payment for l in f.loans)
        monthly_floor = essential_run + debt + f.household_monthly_need
        target_fund = monthly_floor * 4  # farm income is seasonal -> 4 months, not 3
        liquid = f.cash_on_hand
        annual_net = sum(r["net"] for r in rows)
        annual_income = sum(r["crop"] + r["other"] for r in rows)
        gap = max(0.0, target_fund - liquid)
        rec_save = 0.0
        if annual_net > 0:
            rec_save = min(gap, annual_net * 0.5) if gap > 0 else annual_net * 0.25
        return dict(monthly_floor=monthly_floor, target_fund=target_fund, liquid=liquid, gap=gap,
                    annual_net=annual_net, annual_income=annual_income, rec_save=rec_save,
                    lowest=min(rows, key=lambda r: r["balance"]))

    # ---- 4. Equipment affordability -------------------------------------
    def equipment_advice(self, plans, sav):
        w = self.farm.equipment_wish
        if not w:
            return None
        rows_after = self.cashflow(plans, extra_expense=w.cost, extra_month=self.start)
        low_cash_buy = min(r["balance"] for r in rows_after)
        reserve = sav["monthly_floor"] * 2          # minimum cushion
        payback = w.cost / w.expected_annual_benefit if w.expected_annual_benefit > 0 else float("inf")
        roi = w.expected_annual_benefit / w.cost * 100
        monthly_fin = pmt(w.cost, w.finance_rate_pct, w.finance_years)
        total_fin = monthly_fin * w.finance_years * 12
        interest = total_fin - w.cost

        # Finance scenario: add repayment to every month
        f = self.farm
        orig = f.loans[:]
        f.loans = orig + [Loan("New finance", w.cost, monthly_fin, w.finance_rate_pct)]
        rows_fin = self.cashflow(plans)
        f.loans = orig
        low_cash_fin = min(r["balance"] for r in rows_fin)
        dscr_num = sav["annual_net"] + sum(l.monthly_payment for l in f.loans) * 12
        dscr_den = (sum(l.monthly_payment for l in f.loans) + monthly_fin) * 12
        dscr = dscr_num / dscr_den if dscr_den else float("inf")

        if low_cash_buy >= reserve and payback <= 6:
            verdict, detail = "AFFORDABLE - BUY WITH CASH", (
                "Your cash flow stays above your safety reserve even after paying in full.")
        elif low_cash_fin >= 0 and dscr >= 1.25 and payback <= w.useful_life_years / 2:
            verdict, detail = "AFFORDABLE - FINANCE IT", (
                "Paying cash would squeeze your reserve, but spreading the cost keeps you cash-positive "
                f"with a debt-service cover of {dscr:.2f}x (lenders like >1.25x).")
        elif low_cash_fin >= 0 and dscr >= 1.0:
            verdict, detail = "MARGINAL - WAIT OR NEGOTIATE", (
                "You can technically make payments, but there's little headroom. Consider a used machine, "
                "a larger deposit after harvest, or hire/contractor options.")
        else:
            verdict, detail = "NOT YET AFFORDABLE", (
                "Cash flow would go negative or debt cover is too thin. Build reserves first, "
                "or revisit after the next harvest sale.")
        return dict(w=w, payback=payback, roi=roi, monthly_fin=monthly_fin, interest=interest,
                    low_cash_buy=low_cash_buy, low_cash_fin=low_cash_fin, reserve=reserve,
                    dscr=dscr, verdict=verdict, detail=detail)

    # ---- 5. Upcoming expenses ------------------------------------------
    def upcoming(self, rows, horizon=4):
        out = []
        for i in range(horizon):
            m = month_idx(self.start, i)
            for e in self.farm.expenses:
                if e.month == m:
                    out.append((i, m, e))
        out.sort(key=lambda t: (t[0], -t[2].amount))
        return out

    # ---- 6. Crop margins ------------------------------------------------
    def margins(self):
        res = []
        for c in self.farm.crops:
            rev = c.expected_output_t * c.current_price_per_t
            cost = c.area_ha * c.cost_per_ha
            be_price = cost / c.expected_output_t if c.expected_output_t else 0
            res.append((c, rev, cost, rev - cost, be_price))
        return res


# --------------------------------------------------------------------------
# Report
# --------------------------------------------------------------------------
def hr(title: str = ""):
    print("\n" + "=" * 78)
    if title:
        print(f" {title}")
        print("=" * 78)


def bar(value: float, vmax: float, width: int = 28) -> str:
    n = int(max(0, min(1, value / vmax)) * width) if vmax > 0 else 0
    return "█" * n + "·" * (width - n)


def report(farm: Farm, start_month: int):
    adv = FinancialAdvisor(farm, start_month)
    F = Money.f
    plans = [adv.analyse_crop(c) for c in farm.crops]
    rows = adv.cashflow(plans)
    sav = adv.savings_advice(rows, plans)
    equip = adv.equipment_advice(plans, sav)

    hr(f"AI FINANCIAL INSIGHTS - {farm.name.upper()}   (planning from {MONTHS[start_month-1]})")

    # Snapshot
    total_assets = sum(a.value for a in farm.assets) + farm.cash_on_hand
    total_debt = sum(l.balance for l in farm.loans)
    print(f" Cash on hand : {F(farm.cash_on_hand)}")
    print(f" Total assets : {F(total_assets)}   Total debt: {F(total_debt)}   "
          f"Net worth: {F(total_assets - total_debt)}")
    print(f" Gearing (debt / assets): {total_debt / total_assets * 100:.1f}%")

    # 1. Harvest & market
    hr("1. HARVEST FORECAST & WHEN TO SELL")
    for p in plans:
        c = p.crop
        print(f"\n {c.name}: {c.area_ha:g} ha x {c.expected_yield_t_per_ha:g} t/ha = {p.output_t:,.0f} t "
              f"@ {F(c.current_price_per_t)}/t  (harvest {MONTHS[c.harvest_month-1]})")
        for k, v in p.scenario_revenue.items():
            print(f"     {k:<40} {F(v):>10}")
        print(f"   Market trend: {p.trend}.  Price vs. year: {p.price_percentile*100:.0f}th percentile.")
        if p.hold_fraction > 0:
            print(f"   >> RECOMMENDATION: sell {p.sell_now_fraction*100:.0f}% at harvest, "
                  f"hold {p.hold_fraction*100:.0f}% for {MONTHS[p.best_month-1]}.")
        else:
            print("   >> RECOMMENDATION: sell at harvest.")
        print(f"      Why: {p.reasoning}")

    # Margins
    print("\n Crop profitability (before overheads):")
    print(f"   {'Crop':<14}{'Revenue':>10}{'Growing cost':>14}{'Margin':>10}{'Break-even £/t':>16}")
    for c, rev, cost, mar, be in adv.margins():
        flag = "  <-- thin margin" if be > c.current_price_per_t * 0.85 else ""
        print(f"   {c.name:<14}{F(rev):>10}{F(cost):>14}{F(mar):>10}{be:>15,.0f}{flag}")

    # 2. Cash flow
    hr("2. 12-MONTH INCOME, COST & CASH-FLOW PLAN")
    vmax = max(abs(r["balance"]) for r in rows) or 1
    print(f" {'Mon':<5}{'Crop sales':>11}{'Other inc.':>11}{'Costs':>10}{'Net':>10}{'Balance':>10}")
    for r in rows:
        warn = " !!" if r["balance"] < 0 else (" !" if r["balance"] < sav["monthly_floor"] else "")
        print(f" {MONTHS[r['month']-1]:<5}{F(r['crop']):>11}{F(r['other']):>11}{F(r['costs']):>10}"
              f"{F(r['net']):>10}{F(r['balance']):>10}  {bar(max(r['balance'],0), vmax)}{warn}")
    print(f"\n 12-month totals: income {F(sav['annual_income'])}, "
          f"costs {F(sav['annual_income'] - sav['annual_net'])}, net {F(sav['annual_net'])}")
    low = sav["lowest"]
    print(f" Lowest balance: {F(low['balance'])} in {MONTHS[low['month']-1]}")

    print("\n Stress tests (12-month closing balance):")
    for label, y, p_ in [("Base case", 1, 1), ("Poor harvest (-20% yield)", 0.8, 1),
                         ("Price drop (-15%)", 1, 0.85), ("Both (-20% yield, -15% price)", 0.8, 0.85)]:
        rr = adv.cashflow(plans, yield_factor=y, price_factor=p_)
        print(f"   {label:<34} end {F(rr[-1]['balance']):>10}   lowest {F(min(x['balance'] for x in rr)):>10}")

    # 3. Savings
    hr("3. HOW MUCH TO SAVE")
    print(f" Essential monthly outgoings (costs + loans + household): {F(sav['monthly_floor'])}")
    print(f" Seasonal-income safety fund target (4 months):            {F(sav['target_fund'])}")
    print(f" Current liquid cash:                                      {F(sav['liquid'])}")
    if sav["gap"] > 0:
        print(f"\n >> Your safety fund is {F(sav['gap'])} short. "
              f"Move {F(sav['rec_save'])} of this year's projected surplus into a reserve account "
              f"to close the gap (capped at 50% of projected net profit).")
    else:
        print(f"\n >> Safety fund is fully covered. Direct ~{F(sav['rec_save'])} "
              "(25% of surplus) to a tax/investment reserve and consider overpaying your "
              "highest-interest debt.")
    if low["balance"] < sav["monthly_floor"]:
        print(f" >> Cash dips to {F(low['balance'])} in {MONTHS[low['month']-1]}: arrange an overdraft/"
              "seasonal credit line now, while you're not in a squeeze.")
    hi = max(farm.loans, key=lambda l: l.interest_rate_pct, default=None)
    if hi and hi.interest_rate_pct >= 7 and hi.balance > 0:
        print(f" >> '{hi.name}' costs {hi.interest_rate_pct:g}% - clearing it after harvest saves "
              f"~{F(hi.balance * hi.interest_rate_pct / 100)}/yr in interest.")

    # 4. Equipment
    hr("4. CAN YOU AFFORD NEW EQUIPMENT?")
    if equip:
        w = equip["w"]
        print(f" {w.name}: {F(w.cost)}  (expected benefit {F(w.expected_annual_benefit)}/yr)")
        print(f"   Payback: {equip['payback']:.1f} years   Return: {equip['roi']:.1f}%/yr   "
              f"Life: {w.useful_life_years} yrs")
        print(f"   Lowest cash if bought outright:  {F(equip['low_cash_buy'])} "
              f"(safety reserve {F(equip['reserve'])})")
        print(f"   Finance: {F(equip['monthly_fin'])}/month for {w.finance_years} yrs at "
              f"{w.finance_rate_pct:g}% (interest cost {F(equip['interest'])})")
        print(f"   Lowest cash if financed:         {F(equip['low_cash_fin'])}   "
              f"Debt-service cover: {equip['dscr']:.2f}x")
        print(f"\n >> VERDICT: {equip['verdict']}\n    {equip['detail']}")
        best = ("after harvest sales land" if plans else "when cash is strongest")
        peak = max(rows, key=lambda r: r["balance"])
        print(f"    Best time to buy: around {MONTHS[peak['month']-1]} ({best}) - your cash peaks then.")
    else:
        print(" No equipment purchase entered.")

    # 5. Upcoming expenses
    hr("5. PREPARING FOR UPCOMING EXPENSES (next 4 months)")
    ups = adv.upcoming(rows)
    if not ups:
        print(" No large one-off expenses scheduled.")
    run_bal = farm.cash_on_hand
    for i, m, e in ups:
        bal_at = rows[i]["balance"]
        status = "OK" if bal_at >= e.amount else "SHORTFALL RISK"
        print(f" {MONTHS[m-1]}: {e.name:<30}{F(e.amount):>9}   projected balance {F(bal_at):>9}  [{status}]")
    near_total = sum(e.amount for i, m, e in ups)
    print(f"\n >> {F(near_total)} of one-off bills fall in the next 4 months. "
          f"Set aside ~{F(near_total/4)} a month in a ring-fenced account.")
    short = [r for r in rows[:4] if r["balance"] < 0]
    if short:
        print(" >> Cash goes negative before the next sale: bring forward part of your harvest sale, "
              "negotiate supplier credit terms, or use a pre-agreed credit line.")

    # Action summary
    hr("PRIORITY ACTIONS")
    acts = []
    for p in plans:
        if p.hold_fraction > 0:
            acts.append(f"Sell {p.crop.name}: {p.sell_now_fraction*100:.0f}% at harvest, "
                        f"hold {p.hold_fraction*100:.0f}% until {MONTHS[p.best_month-1]}.")
        else:
            acts.append(f"Sell {p.crop.name} at harvest.")
    if sav["gap"] > 0:
        acts.append(f"Build the safety fund: save {F(sav['rec_save'])} from surplus.")
    if equip:
        acts.append(f"Equipment: {equip['verdict'].title()}.")
    if ups:
        acts.append(f"Ring-fence {F(near_total)} for bills due in the next 4 months.")
    thin = [c.name for c, rev, cost, mar, be in adv.margins() if be > c.current_price_per_t * 0.85]
    if thin:
        acts.append(f"Review costs/contracts for thin-margin crop(s): {', '.join(thin)}.")
    for n, a in enumerate(acts, 1):
        print(f" {n}. {a}")
    print("\n Note: These are model-based estimates, not regulated financial advice. "
          "Check with your accountant/adviser before major decisions.\n")


# --------------------------------------------------------------------------
# I/O
# --------------------------------------------------------------------------
def farm_from_dict(d: dict) -> Farm:
    return Farm(
        name=d["name"],
        cash_on_hand=d["cash_on_hand"],
        household_monthly_need=d.get("household_monthly_need", 0),
        crops=[Crop(**c) for c in d["crops"]],
        assets=[Asset(**a) for a in d.get("assets", [])],
        income=[CashItem(**i) for i in d.get("income", [])],
        expenses=[CashItem(**e) for e in d.get("expenses", [])],
        loans=[Loan(**l) for l in d.get("loans", [])],
        equipment_wish=EquipmentWish(**d["equipment_wish"]) if d.get("equipment_wish") else None,
    )


def ask(prompt: str, cast=str, default=None):
    while True:
        raw = input(f"{prompt}" + (f" [{default}]" if default is not None else "") + ": ").strip()
        if not raw and default is not None:
            return default
        try:
            return cast(raw)
        except ValueError:
            print("  Please enter a valid value.")


def interactive_farm() -> Farm:
    print("Let's build your farm profile (press Enter to accept defaults).\n")
    name = ask("Farm name", str, "My Farm")
    cash = ask("Cash on hand", float, 10000.0)
    house = ask("Household monthly spending", float, 2000.0)
    crops = []
    while ask("Add a crop? (y/n)", str, "y").lower().startswith("y"):
        n = ask("  Crop name")
        crops.append(Crop(
            n, ask("  Area (hectares)", float), ask("  Expected yield (t/ha)", float),
            ask("  Harvest month (1-12)", int), ask("  Current price per tonne", float),
            [], ask("  Storage cost per tonne per month", float, 0.0),
            ask("  Growing cost per hectare", float, 0.0)))
        print("  (Add a 12-month price history in the JSON file for timing advice.)")
    exp = []
    while ask("Add an expense? (y/n)", str, "y").lower().startswith("y"):
        exp.append(CashItem(ask("  Name"), ask("  Amount", float),
                            ask("  Month (1-12, or 0 = every month)", int, 0)))
    inc = []
    while ask("Add non-crop income? (y/n)", str, "n").lower().startswith("y"):
        inc.append(CashItem(ask("  Name"), ask("  Amount", float),
                            ask("  Month (1-12, or 0 = every month)", int, 0), False))
    return Farm(name, cash, crops, [], inc, exp, [], None, house)


def main():
    ap = argparse.ArgumentParser(description="AI Financial Insights for farmers")
    ap.add_argument("--sample", action="store_true", help="run with the demo farm")
    ap.add_argument("--data", help="path to farm JSON")
    ap.add_argument("--export", help="write the demo farm to a JSON template and exit")
    ap.add_argument("--interactive", action="store_true", help="enter data via prompts")
    ap.add_argument("--month", type=int, default=date.today().month, help="starting month 1-12")
    ap.add_argument("--currency", default="£", help="currency symbol")
    args = ap.parse_args()

    Money.symbol = args.currency
    if args.export:
        with open(args.export, "w") as fh:
            json.dump(asdict(sample_farm()), fh, indent=2)
        print(f"Template written to {args.export}")
        return
    if args.data:
        with open(args.data) as fh:
            farm = farm_from_dict(json.load(fh))
    elif args.interactive:
        farm = interactive_farm()
    elif args.sample or len(sys.argv) == 1:
        farm = sample_farm()
    else:
        ap.print_help()
        return
    if not 1 <= args.month <= 12:
        sys.exit("--month must be 1-12")
    report(farm, args.month)


if __name__ == "__main__":
    main()
