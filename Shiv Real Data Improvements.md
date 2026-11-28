# Shiv: Real Data Improvements (pitch prep)

What real Thai data HarvestLens uses, where it comes from, how we used it, and what it changed. Owner: Shiv (T3: harvest, assets, real prices). Numbers are as of 28 Nov 2026 on `main`.

---

## 1. The 30-second version

- **Every price in the app is a real Thai farm-gate price,** not a made-up one. We use the government's daily NABC prices plus 15 years of FAOSTAT history.
- **Our price model was tested on real data.** We checked every forecast against what prices actually did, using only data from before the forecast date. For rice, 30 days ahead, it is off by about **4%** on average.
- **The ranges are honest.** Every income range covers at least 80% of what really happened in past years at that horizon. For rice, held-out coverage went from 68–85% to **90–92%**.
- **The crops are the ones Thai farmers actually grow.** We picked the 7 crops from Thailand's harvested area: rice, cassava, sugarcane, plus rubber, oil palm, maize and pineapple.
- **Yields come from official Thai national averages** (FAOSTAT 2020–24), not guesses.
- **Somchai's costs come from the National Statistical Office.** His household spending (฿12,344 a month) is the NSO 2024 average for the Northeast. His cost of money is the BAAC farmer loan rate (6.575% a year).
- **Biology comes from evidence.** Hom Mali rice flowers by day length in October, so it is harvested in early December whatever the planting date. Sugarcane waits for the mills' crushing season. Rubber output follows the Department of Agriculture's month-by-month figures.

---

## 2. Every data source

| # | Source | Publisher | What it contains | Coverage | File in repo | Used for |
|---|--------|-----------|------------------|----------|--------------|----------|
| 1 | **NABC farm-gate prices** (nabc.go.th/dashboard/farm-prices) | National Agricultural Big Data Center, publishing the Office of Agricultural Economics' (OAE) daily prices | Daily median / low / high price paid to farmers at major buying markets, and the number of markets | ~1 year daily, 24–26 Nov 2025 → 24–26 Nov 2026 (~239 days per product) | `api/app/datasets/nabc_farm_prices.csv` | Current price level and trend for **Hom Mali paddy, cassava (25% starch), maize (14.5% moisture), oil palm bunches (15% oil), unsmoked rubber sheet grade 3**. Price-model backtests. FairPrice "NABC reference price" next to buyer offers. Harvest income calculator. |
| 2 | **FAOSTAT monthly producer prices, Thailand** | UN Food and Agriculture Organization | Monthly farm-gate prices (THB per tonne, converted to THB/kg) | Jan 2010 → Jan 2025. Paddy 158 months, cassava, maize and pineapple 170, rubber 159, oil palm 74 (from 2018), sugarcane 86 (Nov–May only) | `api/app/datasets/faostat_thai_monthly_prices.csv` | **15 years of history** to pick the model and set price ranges beyond 90 days. The **only** price source for **pineapple and sugarcane** (no NABC series). Proof of the sugarcane crushing season. |
| 3 | **FAOSTAT crop yields, Thailand** | UN FAO | National yield per crop per year (kg/ha, converted to kg/rai; 1 rai = 0.16 ha) | 1961 → 2024 | `api/app/datasets/faostat_thai_yields.csv` | **Yield per rai** for all 7 crops (2020–24 average). Tests check our yields stay close to it. |
| 4 | **FAOSTAT livestock producer prices, Thailand** | UN FAO | Yearly farm-gate live-weight price for cattle, buffalo, pig, chicken, duck | 1991 → 2024 | `api/app/datasets/faostat_thai_livestock_prices.csv` | **Valuing animals on the Assets screen:** head × typical live weight × FAOSTAT price per kg. |
| 5 | **FAOSTAT harvested area, Thailand (2024)** | UN FAO | Area harvested per crop | 2024 | not stored (used once to choose crops) | **Choosing the 4 new crops:** rubber 22.5M rai, oil palm 6.3M, maize 6.1M. Mango came next, but its price series ends in 2023 and is lumped with guava and mangosteen, so pineapple was chosen instead. |
| 6 | **World Bank Pink Sheet, Thai rice export prices** | World Bank Commodity Markets | Monthly Thai 5%, 25% and A1 rice, USD/tonne FOB Bangkok | Jan 1960 → Oct 2026 | `api/app/datasets/worldbank_thai_rice_monthly.csv` | **Seasonal shape of rice prices.** It correlates 0.86 with NABC Hom Mali paddy over the year of overlap. A seasonal model built on it was tested and *not* chosen, because the simple model was as good (see §4). |
| 7 | **Thai Tapioca Trade Association (TTTA) cassava root price** | TTTA (tapiocathai.org) | Monthly domestic price of fresh cassava roots at 25% starch | Jan 2023 → Oct 2026 | `api/app/datasets/ttta_cassava_monthly.csv` | **Extends cassava history** back before NABC starts. It matches NABC within **2.3%** on the 12 overlapping months, so it counts as the same price. |
| 8 | **DOA Thai Rubber Statistics** | Department of Agriculture (Rubber Research Institute) | Thai natural-rubber output by month and by year | Monthly: all of 2022, Jan–Mar 2020, Jan–Jun 2026. Yearly: 2016–2025 | `api/app/datasets/doa_rubber_production.csv` | **Rubber's month-by-month output:** January is about 1.16× an average month, and April–June about 0.87× (leaf fall). A rubber plot's monthly harvest is weighted by this instead of a flat 1/12. |
| 9 | **NSO Household Socio-Economic Survey 2024** | National Statistical Office of Thailand | Average household consumption spending by region | 2024, Northeast | `api/app/seed.json` (Somchai's household expense) | **Somchai's living costs:** Northeast consumption ฿15,667 minus transport ฿3,323 = **฿12,344 a month**. Fuel stays its own line. The old seed said ฿4,500. |
| 10 | **BAAC loan interest rates** (baac.or.th) | Bank for Agriculture and Agricultural Cooperatives (the state farm bank) | MRR (rate for good individual borrowers) | Checked 28 Nov 2026 | `api/app/routers/fairprice.py` (`BAAC_MRR_PCT_PER_YEAR = 6.575`) | **Cost of waiting to be paid** in FairPrice: 6.575% a year = 0.548% a month. A buyer who pays in 30 days is worth a little less than one who pays cash. |
| 11 | **Rice science: Hom Mali (KDML105) is photoperiod-sensitive** | Rice literature, plus NABC prices as a check | Hom Mali flowers when the days shorten (around October), whatever the planting date | — | `api/app/services/harvest.py` | **Rice harvest date** = flowering (20 Oct, or 45 days after planting if later) + 30 days grain fill = **early December**. Check: NABC shows the new crop arriving on 2 Nov 2026, when Hom Mali paddy fell from ฿17.90 to ฿14.20/kg. |

Every dataset has a fetch script in `api/scripts/` (`fetch_nabc_prices.py`, `fetch_faostat_thailand.py`, `fetch_worldbank_rice.py`, `fetch_ttta_cassava.py`), so anyone can refresh it.

---

## 3. How each feature uses the data

### Harvest screen (date, yield, income)
- **Yield** = area (rai) × FAOSTAT 2020–24 yield per rai × a condition factor (good / average / poor), ±15%.
  - Cassava 3,300 kg/rai (old guess 3,500), sugarcane 8,600 (old 11,000), maize 740, pineapple 3,700.
  - Rubber 220 and oil palm 2,900 kg/rai **per year**, shown one month at a time.
  - Rice stays at 400 kg/rai. FAOSTAT's ~475 includes irrigated dry-season rice, and rain-fed Hom Mali in Isan yields less.
- **Harvest date:**
  - Hom Mali: flowering rule (row 11 above).
  - Cassava: planted + 300 days. Maize: 120 days. Pineapple: 540 days (first crop).
  - **Sugarcane:** the first day in Dec–Apr that is at least 300 days after planting. FAOSTAT cane prices exist only Nov–May (Dec 14, Jan 16, Feb 14, Mar 14, Apr 10 of 86 months; none June–Oct), which shows when the mills crush.
  - **Rubber / oil palm:** next month of sales once the trees are mature (rubber is tapped from about year 7, oil palm bears from year 3). Rubber is weighted by DOA monthly output.
- **Price at harvest:** the price model's forecast for the harvest date (§4).
- **Income range** = yield range × price range.
- **Stale-data flag:** if a forecast rests on data older than 90 days, the card says so. This applies to pineapple and sugarcane, where FAOSTAT ends in January 2025.

### Price model (`api/app/services/price_model.py`)
- **Inputs:** NABC daily (current level and trend), FAOSTAT and TTTA monthly (long history), World Bank (rice seasonality test).
- **Models tried:**
  - naive: the price stays where it is today
  - drift: today's price plus a damped recent trend
  - revert: drifts back to the 3-year average
  - seasonal: rice only
- **The model is chosen per crop and per horizon** by backtesting, using only data available before each forecast date (no look-ahead).

### Assets screen (net worth)
- **Crops in the field** are valued at the **low end** of the forecast income range (conservative).
- **Livestock:** cattle 250 kg, buffalo 400 kg, pig 100 kg live weight × FAOSTAT live-weight price. Chickens and ducks keep the farmer's own value, because FAOSTAT's price is for broilers, not village chickens.

### FairPrice Lens (which buyer pays most)
- Ranks buyers by **net** income after transport, commission, fees, quality deductions **and payment delay** (BAAC rate).
- Shows the **NABC reference price** next to each offer, with a disclaimer that it is a reference, not a guaranteed offer.

### Insights / cashflow (Home screen)
- 6-month cashflow uses the NSO household spending, fuel, the BAAC loan installment, upcoming bills, and harvest income from the real-price forecast.
- Result for Somchai: **cash runs short by ฿22,364 in May 2026**, before the cassava sells in June. Suggested saving: **฿5,722 a month**.

---

## 4. How we know it works (validation)

**Backtests on real NABC data** (mean absolute error; lower is better):

| Crop | 30 days ahead | 60 days | 90 days | Model chosen |
|------|---------------|---------|---------|--------------|
| Hom Mali rice | 4.3% | 5.5% | 6.5% | naive (drift 4.0% at 30 days was not a big enough gain) |
| Cassava | **4.3%** (naive 5.5%) | **7.3%** (naive 10.5%) | **9.9%** (naive 16.1%) | drift: beats "price stays the same" by up to 6 points |
| Maize | 7.1% | 11.3% | 14.0% | naive |
| Rubber | 5.6% | 7.2% | 9.7% | naive / drift at 60 days |
| Oil palm | 7.4% | 9.6% | 9.9% | naive |

**Long horizons (4–9 months ahead), on 15 years of FAOSTAT/TTTA data:**
- Cassava is often sold about 7 months ahead, so we test those horizons too. Every range is widened to at least the 10th–90th percentile of past outcomes (an 80% range).
- Held-out range coverage: **rice 68–85% → 90–92%; cassava at 6–9 months 34–47% → 62–66%.**
- The "revert to the 3-year average" model beat naive 18–24 months ahead for pineapple (64 vs 71% error), cassava (23 vs 30%), maize and oil palm. It lost for rubber and paddy, so it is only used where it wins.

**Ideas we tested and rejected (shows rigour):**
- **Seasonal rice from FAOSTAT paddy:** made Hom Mali forecasts worse (30 days: 4.9% vs 4.3% naive), because FAOSTAT paddy is all rice, not Hom Mali. Dropped.
- **Seasonal from World Bank export prices:** no better than naive on NABC, so it was not chosen.

**Tests:** 199 automated tests, including checks that our yields stay close to FAOSTAT and that the price model never looks ahead.

---

## 5. What changed for the demo farmer (Somchai: 15 rai Hom Mali + 8 rai cassava, Ubon Ratchathani)

| | Before real data | Now |
|---|---|---|
| Rice harvest | 15 Jan 2026 (planted + 120 days) | **1 Dec 2025** (flowering rule) |
| Rice income | guessed price | **฿83,252–฿122,654** (expected ฿102,300 at ฿15.50/kg, real NABC Hom Mali price) |
| Cassava | yield 3,500 kg/rai | **26,400 kg** (3,300 kg/rai), June 2026, **฿37,250–฿85,615** at ฿2.25/kg |
| Household spending | ฿4,500 a month | **฿12,344 a month** (NSO 2024 Northeast) |
| Cash warning | "short ฿600" | **"Cash short by ฿22,364 in May 2026"** |
| FairPrice delay cost | 1.5% a month (informal credit) | **0.548% a month (BAAC)**. Co-op still wins by **฿14,031** over the Bangkok mill |
| Net worth | ฿1,207,394 | **฿1,200,013** (crops valued at the low end of the range) |
| ฿45,000 tractor | "wait" | **"not affordable"**: checked against every later month, and cash dips in May |

---

## 6. Honest limits (have these ready for judges)

- **Somchai and the FairPrice buyers are fictional demo data.** Prices, yields, costs and rates are real; the farmer and the buyer list are not.
- **NABC only has about one year of daily data,** so short-horizon backtests use ~30–40 test points per horizon. Long horizons lean on FAOSTAT monthly data.
- **Pineapple and sugarcane prices end in January 2025** (FAOSTAT). No newer public Thai source was reachable: data.go.th blocked our network, the Ministry of Commerce API has retail prices only, and the OAE statistics API is internal. The app flags these as stale.
- **Oil palm seasonality is not modelled,** because we found no monthly Thai output data.
- **Rubber's July–December monthly pattern rests on 2022 alone.**
- **Rice yield (400 kg/rai) is a judgment call:** it sits below FAOSTAT's national average, on purpose, for rain-fed Isan Hom Mali.
- **Typical live weights** for cattle, buffalo and pigs are assumptions. A farmer can enter their own.
- **A forecast is a range, not a promise,** and the app says so.

---

## 7. Likely judge questions and short answers

- **"Where do your prices come from?"** The Thai government's daily farm-gate prices (NABC, from the Office of Agricultural Economics), plus 15 years of UN FAO monthly prices.
- **"How accurate is it?"** For rice, about 4% off on average 30 days ahead, tested on real prices without looking ahead. Ranges cover over 80% of past outcomes.
- **"Why these crops?"** They are Thailand's biggest crops by harvested area: rice, cassava and sugarcane, then rubber, oil palm and maize, with pineapple in place of mango, whose price data stops in 2023.
- **"Isn't the farmer made up?"** Yes, Somchai is a demo profile. His living costs (NSO), his loan rate (BAAC), his prices (NABC) and his yields (FAOSTAT) are all real Thai figures.
- **"Why not a fancy ML model?"** We tested more complex models. On one year of daily data, simple models were as good or better, so we only use a more complex one where it actually wins in backtests.
- **"Can it update?"** Yes. Every dataset has a fetch script. Re-run `python -m scripts.fetch_nabc_prices` before a demo.
