# Handoff: real Thai price data in HarvestLens (T3)

Written 2026-11-28 for the next agent. Read `MASTER_PLAN.md` and `CLAUDE.md` first. T3 owns the harvest and assets services and screens, plus the real-price work below.

## Current state (all merged into `main`)
- **#37:** real NABC farm-gate prices, the World Bank rice history, a backtested price model, and an opt-in switch.
- **#38:** real prices **on by default**, fixed insight cards, and updated `DEMO.md` numbers.
- On `main`: `pytest -q` gives **109 passed**, and `npx tsc --noEmit` is clean. No open PRs.
- The deployed API (Render) needs a redeploy or restart to pick up #38.

## What is real vs modelled

| Part | Status | Source / note |
|---|---|---|
| Rice and cassava price at harvest (Harvest screen, cashflow, sell cards, voice) | **REAL** | NABC daily farm-gate prices |
| Price ranges, "storing gives no reliable gain" advice | **REAL** | Backtest on NABC data + 66 years of World Bank rice |
| Yield per rai | ASSUMED | Rice 400, cassava 3,500 kg/rai, ±15%. National cassava is ≈ **2,900** kg/rai (OAE via Statista, 2023), so ours is ~20% high. |
| Crop cycle | ASSUMED | Rice 120 days, cassava 300 days (standard) |
| FairPrice buyer offers | MODELLED | No public source; in line with the real ฿15.50 paddy price |
| Land ฿40,000/rai, equipment values | MODELLED | Treasury appraisal is a manual lookup only |
| Interest / loan rates | NOT MODELLED | BOT spreadsheets (commercial banks only); BAAC blocks bots |
| Somchai's cash, debt, plots, assets, transactions, bills | FICTIONAL | Private household data; a real product would ask the farmer |
| `shared/mock/*.json` (USE_MOCKS mode) and the published demo page | STALE | Still show the old seed numbers |

Pitch wording: *"Crop prices and forecasts use real Thai government farm-gate data, tested against a year of real prices. Somchai is a realistic demo farmer."*

## Files
- `api/app/services/nabc.py`: parses the NABC dashboard. The data sits in `<script id="__NUXT_DATA__">` (Nuxt devalue JSON, decoded only from `farm-prices-detail`). There's a unit guard: rice must be THB/tonne, cassava THB/kg. `load_daily(crop)` returns `[(date, THB/kg)]`.
- `api/scripts/fetch_nabc_prices.py`: refresh with `cd api && python -m scripts.fetch_nabc_prices`, or `--html saved_page.html` to parse a saved page.
- `api/app/datasets/nabc_farm_prices.csv`: 1,904 rows, 2025-11-24 → 2026-11-26. 8 products; `price_thb_per_kg` is filled for `jasmine_rice` (Hom Mali 105 paddy ÷ 1,000), `cassava` (fresh, 25% starch), maize, oil_palm and rubber.
- `api/scripts/fetch_worldbank_rice.py` → `api/app/datasets/worldbank_thai_rice_monthly.csv`: Pink Sheet Thai 5%, 25% and A.1, 1960-01 → 2026-10, USD/t FOB. The script needs `openpyxl`, which isn't in requirements; the app only reads the CSV.
- `api/app/services/price_model.py`: models (naive, damped drift, seasonal), a rolling-origin backtest with no look-ahead, `best_model()`, and `forecast(crop, target, as_of)` → `Forecast(price, low, high, model, backtest_mape_pct)`. Run `python -m app.services.price_model` for the table.
- `api/app/services/harvest.py`: `use_real_prices()` (env `USE_REAL_PRICES`, **default true**) and `_real_price()`. When on, the price is the model forecast as of the demo date, and income low/high also include the price range. Any model error falls back to the seed `market_prices`.
- `api/app/services/insights.py` (T2's file, edited at Shiv's request): `_harvest_sale_facts()` builds one sell card per planted crop at its harvest month, with real crop names. `amount_thb` is the expected income. Negative cash shows the shortfall. `CACHE_VERSION = 2` invalidates old cached cards.
- Tests: `api/tests/test_price_model.py`, `test_harvest_assets.py` (an autouse fixture pins `USE_REAL_PRICES=false` for the formula tests), `test_insight_cards_real_prices.py`.

## Model results (backtest MAPE on real NABC prices)

| | 30 d | 60 d | 90 d | Chosen |
|---|---|---|---|---|
| Hom Mali paddy, naive | 4.3% | 5.5% | 6.5% | naive |
| Cassava, drift | 4.3% | 7.3% | 9.9% | drift |
| Cassava, naive | 5.5% | 10.5% | 16.1% | |

- **Seasonal is scored but never auto-selected.** Out of sample on 2011–2025 World Bank data, it lost to naive (3.69% vs 3.55% one month ahead). Its win on the NABC year came from tuning on that same year.
- **Selection is conservative.** Drift must beat naive by ≥0.5 points (`MIN_GAIN_PCT`).
- **Drift is guarded.** It needs ≥30 days of history (`DRIFT_MIN_DAYS`) and is capped at ±25%. Without that, it once predicted cassava at ฿0.98.
- **Checked against what actually happened:** rice forecast ฿15.50 for 2026-01-15 vs actual ~฿16.4 (5.5% off). Cassava forecast ฿2.25 for 2026-06-20 vs actual ~฿3.40 (**−34%**, during a 50% rally). Always show ranges.

## Demo numbers now (`USE_REAL_PRICES` on)
- **Rice:** 6,600 kg × ฿15.50 = **฿102,300** (฿82,187–฿124,097), harvest 2026-01-15, "in 48 days".
- **Cassava:** 28,000 kg × ฿2.25 = **฿63,000** (฿45,696–฿83,076), June.
- **Net worth:** **฿1,210,274** (total assets ฿1,232,074).
- **Cashflow:** January income ฿102,300; "Cash short by ฿600 in 2025-12".
- Setting `USE_REAL_PRICES=false` restores the old seed numbers (rice ฿90,420, net worth ฿1,206,818).

## Data access
- **Cloud environment `tsinhackathon`** (personal, for this repo) allows these hosts: www.nabc.go.th, agriapi.nabc.go.th, catalog.oae.go.th, data.go.th, data.humdata.org, api.worldbank.org, www.fao.org, faostatservices.fao.org, api.open-meteo.com, www.bot.or.th, www.baac.or.th, www.thairiceexporters.or.th, www.tapiocathai.org, assessprice.treasury.go.th, www.worldbank.org, thedocs.worldbank.org. **Start new sessions on this environment.** The Default environment blocks all of them.
- **Works from the cloud:** NABC dashboard, World Bank Pink Sheet + API, HDX WFP CSV (ends 2020-03), BOT rate xlsx (commercial banks only), OAE catalog pages (metadata only).
- **Free registration:** FAOSTAT API (token), BOT API portal (token). Open-Meteo needs no key but is rate-limited from cloud IPs.
- **Blocked or user-only:**
  - **OAE downloads are geo-blocked to Thailand.** This is the multi-year farm-gate history and the provincial yields.
  - `agriapi.nabc.go.th` returns 403 to bots. data.go.th returns "Access Denied". BAAC bot-blocks. The Thai Rice Exporters site times out.
  - FAO FPMA has no downloadable data. CEIC and Statista are paid.
- **OAE links for a teammate in Thailand:**
  - https://catalog.oae.go.th/dataset/weekly_price_rice (jasmine paddy)
  - https://catalog.oae.go.th/dataset/weekly_price_cassava
  - Search the catalog for "ผลผลิตต่อไร่" (yield per rai) for Ubon (อุบลราชธานี) rice and cassava.

## Open issues / next steps (priority order)
1. **Cassava yield → ~2,900 kg/rai** (`BASELINE_KG_PER_RAI` in harvest.py; a 5-minute change). Then update `DEMO.md` and the tests that pin 28,000 kg. Better: use OAE provincial yields once downloaded.
2. **Move the demo "today" to Nov 2026.** Forecasts currently use only the ~3 days of real data up to 2025-11-28. This needs the seed dates (plots, expenses, transactions) shifted, which touches T1/T2 data, so coordinate.
3. **Load OAE multi-year weekly prices** when someone in Thailand gets them. Add a dataset and include it in `price_model.daily()`; seasonality can then be re-tested on farm-gate data.
4. **Refresh `shared/mock/*.json`** (T1 files) to the real-price numbers for USE_MOCKS mode.
5. **Bugs found earlier in other owners' code, still open:**
   - Voice agent: returns 503 without an OpenAI key unless `USE_AGENT_FALLBACK=true` (Ayush, T5).
   - FairPrice: no cassava buyers in the seed, so cassava gives "no buyers"; three suggested buyers are below.
   - FairPrice: a 500 error on `truck_capacity_kg<=0` or a negative transport cost (fix: `Field(gt=0)` / `Field(ge=0)` in `models.py`, a shared file).
   - Home "Can I afford…?" parses `45000.50` as ฿4,500,050 (T2 `index.tsx`).
   - Voice header title overlaps the language toggle.

   Suggested cassava buyers (engine-tested; the co-op wins and the starch factory with the highest sticker price comes last):

   | id | km | ฿/kg | comm % | fees ฿ | quality % | days |
   |---|---|---|---|---|---|---|
   | buyer-starch-korat (mill) | 180 | 3.10 | 1.0 | 1500 | 5.0 | 21 |
   | buyer-coop-ubon-cassava (cooperative) | 12 | 2.85 | 1.5 | 300 | 2.0 | 5 |
   | buyer-chipyard-local (middleman) | 4 | 2.70 | 2.0 | 0 | 3.0 | 1 |

## Team notes
- Owners: Ayush (T1/T5), TJ (T2 insights/Home), Shiv (T3), Tanishq (T4 FairPrice + DEMO.md).
- `insights.py` (T2) and `DEMO.md` (T4) were edited in #38 at Shiv's request. Tell TJ and Tanishq.
- Merging through the GitHub API worked once Shiv asked for it explicitly. Force-pushes are blocked: use new branches or merge `main` in instead of rebasing.
