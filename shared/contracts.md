# HarvestLens — Shared API Contracts

There is no login. Every request uses `farmer_id = "demo-somchai"`. Money is in **THB (integers)**, area in **rai**, weight in **kg**, dates as `YYYY-MM-DD`.

## Data model (Supabase tables = seed.json keys)

| Table | Key fields |
|---|---|
| `farmers` | id, name, province, household_size, cash_on_hand_thb, savings_thb, debt_thb |
| `plots` | id, farmer_id, crop (`jasmine_rice` \| `cassava` \| `sugarcane` \| `maize` \| `rubber` \| `oil_palm` \| `pineapple`), area_rai, planted_on, condition (`good` \| `average` \| `poor`) |
| `assets` | id, farmer_id, type (`land` \| `equipment` \| `livestock` \| `crop`), name, quantity, unit_value_thb, purchase_year, useful_life_years |
| `transactions` | id, farmer_id, date, kind (`income` \| `expense`), category, amount_thb, recurring (`none` \| `monthly` \| `yearly`) |
| `market_prices` | crop, date, price_thb_per_kg (90 days of history + 60 days of mocked forecast) |
| `buyers` | id, name, type (`mill` \| `middleman` \| `cooperative`), distance_km, offer_thb_per_kg, crop, commission_pct, fixed_fees_thb, quality_deduction_pct, days_to_payment |
| `upcoming_expenses` | id, farmer_id, due_date, label, amount_thb (e.g. school fees, fertiliser, loan repayment) |

## Endpoints

| Method & path | Owner | Returns |
|---|---|---|
| `GET /health` | T1 | `{ ok: true, llm_configured: boolean }` (no secret) |
| `GET /agent/status` | T5 | `{ ok: true, llm_configured: boolean, provider: string, agent_llm_timeout_s: number, tts_configured: boolean }` |
| `POST /agent/tts` | T5 | `{ audio_base64, content_type, source: "elevenlabs"\|"openai"\|"none" }` for `{ text, lang: "en"\|"th" }` — ElevenLabs premade voices first (`ELEVENLABS_API_KEY`); OpenAI TTS fallback if ElevenLabs 402/404/quota; empty/`none` when neither works |
| `GET /farmers/{id}/summary` | T1 | farmer profile + cash, savings, debt |
| `GET /harvest/{id}` | T3 | `HarvestPrediction[]` |
| `POST /harvest/income-calc` | T3 | `HarvestIncomeResponse` — farmer-entered qty × price (optional NABC price) |
| `GET /assets/{id}` | T3 | `AssetOverview` |
| `GET /assets/{id}/shortfall` | T3 | `CashShortfallResponse` — deterministic liquid vs expenses |
| `POST /fairprice/compare` | T4 | `FairPriceResult` |
| `GET /fairprice/market-prices` | T4 | `MarketPricesResponse` — NABC farm-gate quotes (`?crop=&limit=&refresh=`) |
| `POST /fairprice/analyse-offer` | T4 | `AnalyseOfferResponse` — deterministic single-offer net + NABC reference |
| `GET /insights/{id}` | T2 | `InsightsResponse` |
| `POST /insights/{id}/afford` | T2 | `AffordabilityResult` for `{ item, cost_thb }` |
| `POST /agent/chat` | T5 | `{ reply_th, reply_en, used_tools[], source: "llm"\|"fallback" }` for `{ farmer_id, message, prefer_lang?: "en"\|"th" }` — requires OPENAI_API_KEY (HTTP 503 if missing / empty reply, 504 on timeout) unless `USE_AGENT_FALLBACK=true`; reply language follows prefer_lang or detected input |
| `POST /agent/voice` | T5 | `{ transcript_th, reply_th, reply_en, source }` multipart audio + `farmer_id` + optional `prefer_lang=en\|th` — Whisper STT auto-detects Thai or English (not locked to prefer_lang); prefer_lang only biases reply generation; spoken playback via `/agent/tts` |
| `POST /onboarding/detect-parcels` | T1 | Multipart `file` (satellite image) → `DetectParcelsResponse` via Gemini vision (`GEMINI_API_KEY`). Normalized 0–1 boxes only; farmer labels crops in-app. Template boxes when key missing / failure. |
| `POST /onboarding/extract-records` | T1 | Multipart `files` (images) + optional `hint` → `ExtractRecordsResponse` via Gemini vision (`GEMINI_API_KEY`). Always `verified: false`. Empty template fallback when key missing. |
| `POST /onboarding/organise-history` | T1 | `{ records: ExtractedRecordItem[] }` → rolled-up `FinancialHistorySummary` (sums only; no invented prices) |

## User data (write) endpoints

The farmer can enter/edit their own data. Saved on the server (overlay in `api/app/data.py`, persisted to
`api/app/cache/userdata.json`), so insights, harvest, assets, FairPrice and the voice agent all use it.
Every row returned includes `source: "seed" | "user"` (origin; an edited seed row stays `"seed"`). New ids are
server-generated: `user-<prefix>-<8 hex>` (`user-plot-…`, `user-asset-…`, `user-txn-…`, `user-exp-…`, `user-offer-…`).

| Method & path | Body → Returns |
|---|---|
| `PATCH /farmers/{id}/summary` | any subset of `{ name, name_en, province, household_size (≥1), cash_on_hand_thb, savings_thb, debt_thb (≥0) }` → updated `FarmerSummary` |
| `GET /farmers/{id}/{segment}` | → `Row[]` (seed rows with edits applied, deleted hidden, user rows appended) |
| `POST /farmers/{id}/{segment}` | all fields below → `201` + `Row` |
| `PUT /farmers/{id}/{segment}/{row_id}` | full replace of the fields below (seed rows too, stored as an override) → `Row` |
| `DELETE /farmers/{id}/{segment}/{row_id}` | → `{ ok: true }` (seed rows hidden via tombstone) |
| `GET /farmers/{id}/offers?crop=` | → user-entered offers only |
| `POST /farmers/{id}/offers` | `{ name, type? ("middleman"), crop, offer_thb_per_kg (>0), distance_km (≥0), commission_pct? (0–100, 0), fixed_fees_thb? (≥0, 0), quality_deduction_pct? (0–100, 0), days_to_payment? (≥0, 0) }` → `201` + offer |
| `DELETE /farmers/{id}/offers/{offer_id}` | → `{ ok: true }` |
| `POST /farmers/{id}/reset` | → `{ ok: true }` (clears every user edit) |

| segment | table | fields |
|---|---|---|
| `plots` | `plots` | `crop` (`jasmine_rice` \| `cassava` \| `sugarcane`), `area_rai` (>0), `planted_on`, `condition` (`good` \| `average` \| `poor`) |
| `assets` | `assets` | `type` (`land` \| `equipment` \| `livestock` \| `crop`), `name`, `name_en?`, `quantity` (>0), `unit_value_thb` (≥0), `purchase_year` (1950–2030), `useful_life_years` (≥1; optional for land/livestock, default 30) |
| `transactions` | `transactions` | `date`, `kind` (`income` \| `expense`), `category`, `amount_thb` (>0), `recurring` (`none` \| `monthly` \| `yearly`) |
| `expenses` | `upcoming_expenses` | `due_date`, `label`, `label_en?`, `amount_thb` (>0) |

User offers flow into `POST /fairprice/compare` (`data.get_buyers` includes them) with `buyer_name_en` = their
`name`; the app spots them by `buyer_id.startswith("user-offer-")`. Any write clears the insights cache.
Errors: validation → 422; unknown farmer → 404; unknown row → 404 `{ "detail": "NOT_FOUND" }`.

## Response shapes

```ts
type HarvestPrediction = {
  plot_id: string; crop: string; area_rai: number;
  expected_harvest_date: string;
  yield_kg: { low: number; expected: number; high: number };
  forecast_price_thb_per_kg: number;
  income_thb: { low: number; expected: number; high: number };
  explanation_th: string;
  explanation_en?: string;  // UI prefers this when lang=en; falls back to explanation_th
};

type AssetOverview = {
  total_value_thb: number;
  by_type: { type: "land" | "equipment" | "livestock" | "crop"; value_thb: number }[];
  items: { id: string; name: string; name_en?: string; type: string; quantity: number; value_thb: number; note_th?: string; note_en?: string }[];
  net_worth_thb: number;  // total assets + cash + savings - debt
};

type HarvestIncomeRequest = {
  crop: string; quantity_kg: number; price_thb_per_kg?: number;
};

type HarvestIncomeResponse = {
  crop: string; quantity_kg: number; price_thb_per_kg: number; income_thb: number;
  price_source: "farmer" | "nabc";
  price_date?: string;
  reference_low_thb_per_kg?: number; reference_high_thb_per_kg?: number;
  disclaimer_th: string; disclaimer_en: string;
};

type CashShortfallResponse = {
  cash_on_hand_thb: number; savings_thb: number; debt_thb: number; liquid_thb: number;
  next_expense?: { due_date: string; label_th: string; label_en: string; amount_thb: number };
  shortfall_vs_next_expense_thb: number;
  lowest_balance_month?: string; lowest_balance_thb?: number;
  projected_shortfall_thb: number; suggested_monthly_saving_thb: number;
  summary_th: string; summary_en: string;
  source_note_th: string; source_note_en: string;
};

type FairPriceRequest = {
  crop: string; quantity_kg: number;
  transport_cost_per_km_thb?: number;   // default 12
  truck_capacity_kg?: number;           // default 5000
  buyer_ids?: string[];                 // default: all buyers for that crop
};

type OfferBreakdown = {
  buyer_id: string; buyer_name: string; buyer_name_en?: string;
  offer_thb_per_kg: number;
  gross_thb: number; transport_thb: number; commission_thb: number;
  fixed_fees_thb: number; quality_deduction_thb: number;
  payment_delay_cost_thb: number;
  net_thb: number; net_thb_per_kg: number;
  days_to_payment: number; rank: number;
  reason_codes: string[];   // e.g. ["HIGHEST_NET", "FAR_DISTANCE", "SLOW_PAYMENT"]
};

type FairPriceResult = {
  best_buyer_id: string;
  offers: OfferBreakdown[];               // sorted by rank
  extra_vs_worst_thb: number;
  extra_vs_highest_headline_thb: number;  // "the highest sticker price isn't the best deal"
  summary_th: string;                     // filled by the T4 router via LLM; engine leaves it ""
  summary_en?: string;                    // UI prefers this when lang=en
};

/** Published NABC farm-gate / market quote — never invented. */
type MarketPriceQuote = {
  crop?: string;
  product: string;
  product_name_th: string; product_name_en: string;
  market_th: string; market_en: string;
  province_th: string; province_en: string;
  price_thb_per_kg?: number;
  low_thb_per_kg?: number; high_thb_per_kg?: number;
  price_raw: number; unit_raw: string; unit: string;
  date: string;  // YYYY-MM-DD
  n_markets?: number;
  source: string; source_url: string;
  period: string;  // daily | weekly | monthly
};

type MarketPricesResponse = {
  quotes: MarketPriceQuote[];
  refreshed: boolean;
  disclaimer_th: string; disclaimer_en: string;
};

type AnalyseOfferRequest = {
  crop: string; quantity_kg: number; offer_thb_per_kg: number;
  transport_thb?: number; distance_km?: number;
  transport_cost_per_km_thb?: number; truck_capacity_kg?: number; round_trip?: boolean;
  commission_pct?: number; fixed_fees_thb?: number; quality_deduction_pct?: number;
  days_to_payment?: number; grade_label?: string; payment_terms?: string;
};

type AnalyseOfferResponse = {
  crop: string; quantity_kg: number; offer_thb_per_kg: number;
  gross_thb: number; transport_thb: number; commission_thb: number;
  fixed_fees_thb: number; quality_deduction_thb: number; payment_delay_cost_thb: number;
  net_thb: number; net_thb_per_kg: number; days_to_payment: number;
  grade_label?: string; payment_terms?: string;
  reference_thb_per_kg?: number; reference_date?: string; reference_source?: string;
  reference_low_thb_per_kg?: number; reference_high_thb_per_kg?: number;
  vs_reference_thb_per_kg?: number; vs_reference_net_thb_per_kg?: number;
  disclaimer_th: string; disclaimer_en: string;
  explanation_th: string; explanation_en: string;
};

type InsightCard = {
  id: string;
  type: "sell_timing" | "savings" | "affordability" | "upcoming_expense" | "cashflow_warning";
  priority: 1 | 2 | 3;
  title_th: string; body_th: string;
  title_en: string; body_en: string;
  amount_thb?: number;
  action_th?: string;
  action_en?: string;
};

type InsightsResponse = {
  cashflow_6m: { month: string; income_thb: number; expenses_thb: number; balance_thb: number }[];
  suggested_monthly_saving_thb: number;
  cards: InsightCard[];
  generated_at: string;
  source: "llm" | "cached";
};

type AffordabilityResult = {
  item: string; cost_thb: number;
  verdict: "yes" | "wait" | "no";
  best_month_to_buy?: string;
  reasoning_th: string; reasoning_en: string;
};

type ExtractedRecordItem = {
  id: string;
  kind: "sale" | "buyer_offer" | "expense" | "loan";
  date?: string;            // YYYY-MM-DD
  crop?: string;
  quantity_kg?: number;
  price_thb_per_kg?: number;
  amount_thb?: number;      // integer THB
  counterparty?: string;
  repayment_terms?: string;
  debt_thb?: number;
  notes?: string;
  verified: boolean;        // false until farmer confirms — never treat as fact
  source_image?: string;
};

type FinancialHistorySummary = {
  total_sales_thb: number;
  total_expenses_thb: number;
  total_debt_thb: number;
  sale_count: number;
  expense_count: number;
  loan_count: number;
  offer_count: number;
};

type ExtractRecordsResponse = {
  records: ExtractedRecordItem[];
  history: FinancialHistorySummary;
  source: "gemini" | "fallback";
  verified: false;
  disclaimer_th: string;
  disclaimer_en: string;
};

/** Normalized 0–1 box on the satellite image (top-left origin). */
type ParcelBoxNorm = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type DetectedParcel = {
  id: string;
  box: ParcelBoxNorm;
  confidence?: number | null;
};

type DetectParcelsResponse = {
  parcels: DetectedParcel[];
  source: "gemini" | "fallback";
  disclaimer_th: string;
  disclaimer_en: string;
};

type AgentTtsRequest = { text: string; lang: "en" | "th" };
type AgentTtsResponse = {
  audio_base64: string;       // empty when no cloud TTS available
  content_type: string;       // "audio/mpeg"
  source: "elevenlabs" | "openai" | "none";
};
```
