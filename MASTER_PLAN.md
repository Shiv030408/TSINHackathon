# HarvestLens — Master Plan

> AI financial copilot for small-scale Thai farmers.
> **5-hour hackathon · 4 people · GitHub · own AI agents + Codex**

Everyone (and every AI agent) reads this file first. If something here is wrong, fix it in a PR to `main` and tell the team. Don't just quietly work around it.

---

## 0. TL;DR

| | |
|---|---|
| **Stack** | Expo (React Native, TypeScript) · FastAPI (Python 3.11) · Supabase (Postgres, no auth) |
| **AI** | One LLM provider for everything, picked at kickoff (OpenAI is the easy default since we already need Codex; Gemini is fine too) |
| **Data** | Mocked/seeded realistic data for one demo farmer. The LLM does the reasoning. No live data feeds. |
| **Demo** | One farmer, "Somchai" (fictional), a jasmine rice + cassava farmer in Isan. Everything in THB and rai. |
| **Rule #1** | The demo path working end to end beats any feature being perfect. |
| **Feature freeze** | **3:45**. After that it's bug fixes, polish and the pitch only. |

### Who does what

| Task | Owner | What |
|---|---|---|
| **T1** Foundation, app shell & deploy | Ayush | Repo, contracts, Expo shell, Supabase seed, API on Render |
| **T2** AI Financial Insights (**core feature**) | TJ | Insights engine + Home dashboard |
| **T3** Harvest Prediction & Asset Overview | Shiv | Two endpoints + two screens |
| **T4** FairPrice Lens | Tanishq | Screen + endpoint, and reviews/merges Codex's engine |
| **T4.1** FairPrice calculator engine | **Codex** (supervised by Tanishq) | Pure Python calculator + unit tests |
| **T5** AI Voice Agent (Thai) | Ayush (after T1) | Push-to-talk Thai voice/chat over the other features |

> Ayush leads (repo + voice). Swap TJ/Shiv/Tanishq around freely if someone prefers a different task.

---

## 1. Timeline (5:00 total)

| Time | What happens |
|---|---|
| **0:00–0:15** | Kickoff. Pick the LLM provider, share keys in a private channel (never in git). Ayush creates the repo and pushes the skeleton + `shared/contracts.md` straight from this plan. |
| **0:15** | Tanishq starts **Codex on T4.1** using the prompt in §6. Everyone else clones and points their agent at this file + their task section. |
| **0:15–0:45** | Ayush finishes T1 core: Expo tabs, `api/` skeleton with **mock responses for every endpoint**, Supabase schema + seed, deploy to Render. Others build against the contract using local mock JSON so nobody is blocked. |
| **0:45–2:45** | Parallel build. Every PR is small and merges into `main` as soon as it runs. |
| **2:45 checkpoint** | 5-minute standup: what's working, what gets cut. Use the "Cut if behind" lines below. |
| **2:45–3:45** | Integration: swap mocks for real endpoints, run the demo script end to end on a real phone. |
| **3:45** | 🧊 **Feature freeze.** |
| **3:45–4:30** | Bug fixes, Thai copy check, loading/empty states, cached fallbacks for every AI call. |
| **4:30–5:00** | Pitch rehearsal ×2, **record a backup demo video**, submit. |

---

## 2. Repo structure (monorepo)

```
harvestlens/
├── MASTER_PLAN.md          # this file
├── AGENTS.md               # rules for AI agents (Codex reads this; copy to CLAUDE.md etc.)
├── shared/
│   ├── contracts.md        # API request/response shapes, single source of truth
│   └── mock/               # example JSON response for every endpoint
├── app/                    # Expo app (TypeScript)
│   ├── app/                # expo-router screens
│   │   ├── (tabs)/index.tsx      # Home = Insights dashboard   (T2)
│   │   ├── (tabs)/harvest.tsx    # Harvest Prediction          (T3)
│   │   ├── (tabs)/fairprice.tsx  # FairPrice Lens              (T4)
│   │   ├── (tabs)/assets.tsx     # Asset Overview              (T3)
│   │   └── voice.tsx             # Voice agent modal           (T5)
│   └── src/
│       ├── api/client.ts         # typed fetch wrapper + USE_MOCKS flag (T1)
│       ├── types.ts              # TS types mirroring contracts.md (T1)
│       ├── components/           # shared UI (T1 creates, anyone adds)
│       ├── i18n/th.ts, en.ts     # all UI strings
│       └── theme.ts
├── api/                    # FastAPI
│   ├── app/main.py
│   ├── app/models.py       # Pydantic models mirroring contracts.md (T1)
│   ├── app/data.py         # data access: Supabase OR seed JSON fallback (T1)
│   ├── app/llm.py          # one LLM wrapper used by everyone (T1)
│   ├── app/routers/        # insights.py (T2), harvest.py + assets.py (T3), fairprice.py (T4), voice.py (T5)
│   ├── app/services/       # insights.py (T2), harvest.py + assets.py (T3), fairprice.py (T4.1 Codex), agent.py (T5)
│   └── tests/
└── supabase/
    ├── schema.sql
    └── seed.sql            # + api/app/seed.json with the same data
```

**Folder ownership = how we avoid merge conflicts.** Only touch files your task owns. Need a change in a shared file (`types.ts`, `models.py`, `contracts.md`, `llm.py`)? Make a tiny separate PR and post in the chat.

---

## 3. GitHub workflow

- Branches are `t<N>-<short-name>`, e.g. `t2-insights-engine`, `t4.1-codex-fairprice`.
- **Small PRs, merge often** (aim for one every 30–45 min). Squash merge. No long-lived branches.
- No formal review needed except: **Codex's PR gets reviewed by Tanishq**, and any change to contracts or shared files gets a 👍 from one other person.
- `main` must always run. If you break it, fixing it is your top priority.
- Before you push: `cd api && pytest -q` and `cd app && npx tsc --noEmit`.
- Secrets go in `.env` only (gitignored). `.env.example` lists the variable names.

### Env vars (`api/.env`)
```
LLM_PROVIDER=openai            # or gemini
OPENAI_API_KEY=
GEMINI_API_KEY=
USE_AGENT_FALLBACK=false       # true = canned /agent replies without a key (demo only)
LLM_TIMEOUT_S=8                # insights / FairPrice summary
AGENT_LLM_TIMEOUT_S=32         # agent reply + Whisper (one LLM round for chat)
ELEVENLABS_API_KEY=            # TTS EN+TH — set on Render dashboard; never commit
ELEVENLABS_VOICE_ID_EN=        # optional premade voice (default George)
ELEVENLABS_VOICE_ID_TH=        # optional premade voice (default Alice)
SUPABASE_URL=
SUPABASE_SERVICE_KEY=
USE_SEED_JSON=false            # true = skip Supabase and read app/seed.json (offline fallback)
```
`app/.env`: `EXPO_PUBLIC_API_URL=https://<render-url>` and `EXPO_PUBLIC_USE_MOCKS=false`

`api/app/llm.py` loads `api/.env` then repo-root `.env` via absolute paths (cwd-independent).
Without `OPENAI_API_KEY`, `/agent/chat` and `/agent/voice` return **HTTP 503** unless `USE_AGENT_FALLBACK=true`.
Agent LLM/STT uses **20s** per call so tool-calling is not killed by the default 8s single-shot timeout.
`GET /health` and `GET /agent/status` include `llm_configured: boolean` (never the secret).

---

## 4. Shared contracts (T1 copies this into `shared/contracts.md` at 0:15)

There is no login. Every request uses `farmer_id = "demo-somchai"`. Money is in **THB (integers)**, area in **rai**, weight in **kg**, dates as `YYYY-MM-DD`.

### Data model (Supabase tables = seed.json keys)
| Table | Key fields |
|---|---|
| `farmers` | id, name, province, household_size, cash_on_hand_thb, savings_thb, debt_thb |
| `plots` | id, farmer_id, crop (`jasmine_rice` \| `cassava` \| `sugarcane` \| `maize` \| `rubber` \| `oil_palm` \| `pineapple`), area_rai, planted_on, condition (`good` \| `average` \| `poor`) |
| `assets` | id, farmer_id, type (`land` \| `equipment` \| `livestock` \| `crop`), name, quantity, unit_value_thb, purchase_year, useful_life_years |
| `transactions` | id, farmer_id, date, kind (`income` \| `expense`), category, amount_thb, recurring (`none` \| `monthly` \| `yearly`) |
| `market_prices` | crop, date, price_thb_per_kg (90 days of history + 60 days of mocked forecast) |
| `buyers` | id, name, type (`mill` \| `middleman` \| `cooperative`), distance_km, offer_thb_per_kg, crop, commission_pct, fixed_fees_thb, quality_deduction_pct, days_to_payment |
| `upcoming_expenses` | id, farmer_id, due_date, label, amount_thb (e.g. school fees, fertiliser, loan repayment) |

### Endpoints
| Method & path | Owner | Returns |
|---|---|---|
| `GET /health` | T1 | `{ ok: true }` |
| `GET /farmers/{id}/summary` | T1 | farmer profile + cash, savings, debt |
| `GET /harvest/{id}` | T3 | `HarvestPrediction[]` |
| `GET /assets/{id}` | T3 | `AssetOverview` |
| `POST /fairprice/compare` | T4 | `FairPriceResult` |
| `GET /insights/{id}` | T2 | `InsightsResponse` |
| `POST /insights/{id}/afford` | T2 | `AffordabilityResult` for `{ item, cost_thb }` |
| `POST /agent/chat` | T5 | `{ reply_th, reply_en, used_tools[] }` for `{ farmer_id, message }` |
| `POST /agent/voice` | T5 | `{ transcript_th, reply_th, reply_en }` (multipart audio upload) |

### Response shapes
```ts
type HarvestPrediction = {
  plot_id: string; crop: string; area_rai: number;
  expected_harvest_date: string;
  yield_kg: { low: number; expected: number; high: number };
  forecast_price_thb_per_kg: number;
  income_thb: { low: number; expected: number; high: number };
  explanation_th: string;
};

type AssetOverview = {
  total_value_thb: number;
  by_type: { type: "land" | "equipment" | "livestock" | "crop"; value_thb: number }[];
  items: { id: string; name: string; type: string; quantity: number; value_thb: number; note_th?: string }[];
  net_worth_thb: number;  // total assets + cash + savings - debt
};

type FairPriceRequest = {
  crop: string; quantity_kg: number;
  transport_cost_per_km_thb?: number;   // default 12
  truck_capacity_kg?: number;           // default 5000
  buyer_ids?: string[];                 // default: all buyers for that crop
};

type OfferBreakdown = {
  buyer_id: string; buyer_name: string;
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
};

type InsightCard = {
  id: string;
  type: "sell_timing" | "savings" | "affordability" | "upcoming_expense" | "cashflow_warning";
  priority: 1 | 2 | 3;
  title_th: string; body_th: string;
  title_en: string; body_en: string;
  amount_thb?: number;
  action_th?: string;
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
```

**T1 also creates `shared/mock/*.json`** with one realistic example per endpoint, so every screen can be built before its backend exists.

---

## 5. Tasks

Each task lists: goal · deliverables · depends on · done when · cut if behind · a starter prompt to paste into your own agent.

---

### T1 — Foundation, App Shell & Deploy · *Ayush · 0:00–0:45*

**Goal:** Nobody is ever blocked waiting for anyone else.

**Deliverables**
1. Repo with the §2 structure, `.gitignore`, `.env.example`, `AGENTS.md` (§7).
2. `shared/contracts.md` (copied from §4) + `shared/mock/*.json` for every endpoint.
3. **Expo app:** `npx create-expo-app` with expo-router; 4 tabs (Home, Harvest, FairPrice, Assets) + a floating 🎤 button that opens `voice.tsx`. `src/api/client.ts` returns mock JSON when `EXPO_PUBLIC_USE_MOCKS=true`. `src/types.ts`, `theme.ts`, `i18n/th.ts`. Basic shared components: `Card`, `Money` (formats ฿12,500), `StatTile`, `LoadingState`, `ErrorState`.
4. **API:** FastAPI app with every router stubbed to return the mock JSON, CORS open, `models.py`, `data.py` (Supabase client with `USE_SEED_JSON` fallback), `llm.py` (`complete(prompt, json_schema=None)` and `transcribe(audio_bytes, lang="th")` wrappers).
5. **Supabase:** `schema.sql` + `seed.sql` for Somchai: 2 plots (15 rai jasmine rice, 8 rai cassava), ~10 assets, 6 months of transactions, 150 days of prices, 4 buyers, 4 upcoming expenses. The same data goes in `api/app/seed.json`.
6. **Deploy** the API to Render and post the URL. Everyone's phone uses Expo Go with `npx expo start --tunnel`.

**Seed data story:** make the buyers interesting. The highest sticker price should be far away with slow payment, so it **isn't** the best net deal. Make Somchai's cash tight in the month school fees are due. These are the two "aha" moments in the demo.

**Done when:** a fresh clone runs both the app and the API, every tab renders mock data, and `/health` responds on Render.
**Cut if behind:** skip Supabase and run on `USE_SEED_JSON=true`. That's totally fine for the demo.

**Agent prompt:**
> Read MASTER_PLAN.md §2–§4 and §7. Scaffold the monorepo exactly as described: an Expo + expo-router TypeScript app with 4 tabs and a voice modal, and a FastAPI app with all endpoints from §4 returning mock JSON from shared/mock. Generate realistic seed data for the demo farmer described in T1, as both supabase/seed.sql and api/app/seed.json. Keep everything minimal and runnable. No auth.

---

### T2 — AI Financial Insights (core feature) · *TJ · 0:15–3:45*

**Goal:** The Home screen tells Somchai, in plain Thai, what to do with his money in the next few months.

**How it works: deterministic maths first, then the LLM explains.** (The LLM never does the arithmetic.)
1. `services/insights.py` builds a **6-month cashflow projection**: recurring income/expenses from `transactions` + `upcoming_expenses` + expected harvest income in the harvest month (call T3's `harvest.predict()`; use the mock until it lands).
2. Works out the facts: lowest-balance month, shortfall (if any), suggested monthly saving (e.g. enough to cover the next big expense + a 1-month buffer), and best sell month for each crop from the `market_prices` forecast.
3. Sends those facts to the LLM with a JSON schema and gets back 3–5 `InsightCard`s in Thai and English.
4. **Cache:** store the last good result in memory + `api/app/cache/insights.json`. On LLM error or timeout (>8s), return the cached version with `source: "cached"`. The demo must never spin forever.
5. `POST /insights/{id}/afford`: "Can I afford a ฿45,000 walk-behind tractor?" Run it through the cashflow → verdict + best month to buy.

**App (Home tab):** greeting, net worth `StatTile` (from `/assets`), a 6-month cashflow bar chart (`react-native-gifted-charts` or plain `View` bars), the insight cards ordered by priority, and an "Can I afford…?" input → verdict card.

**Depends on:** T1 contracts/mocks; T3's harvest service (use mock until ready).
**Done when:** Home shows real LLM-generated Thai cards from seed data, and the afford check returns a sensible verdict.
**Cut if behind:** drop the chart (show the lowest-balance month as text) and drop English fields.

**Agent prompt:**
> Read MASTER_PLAN.md §4 and T2. Implement api/app/services/insights.py and routers/insights.py: a deterministic 6-month cashflow projection from seed data, then an LLM call (via app/llm.py) with a strict JSON schema that returns InsightCards in Thai and English, with a cached fallback. Then build app/app/(tabs)/index.tsx as the Home dashboard using src/api/client.ts. Write pytest tests for the cashflow maths.

---

### T3 — Harvest Prediction & Asset Overview · *Shiv · 0:15–3:45*

**Goal:** Show what's coming in (harvest) and what Somchai owns (assets). These two screens feed T2's numbers.

**Harvest (`services/harvest.py`, expose `predict(farmer_id) -> list[HarvestPrediction]` for T2/T5 to import)**
- `expected_harvest_date = planted_on + crop_cycle_days` (rice ≈ 120, cassava ≈ 300, sugarcane ≈ 365). As built: Hom Mali follows October flowering, sugarcane waits for the Dec-Apr crushing season, maize 120 and pineapple 540 days; rubber and oil palm (perennials) show the next month of sales once mature. See `api/app/services/harvest.py`.
- `yield_expected = area_rai × baseline_kg_per_rai × condition_factor` (baseline from a constants table, e.g. jasmine rice ~400 kg/rai, cassava ~3,500 kg/rai; good 1.1, average 1.0, poor 0.8). Low/high = ±15%.
- Price = forecast `market_prices` value nearest the harvest date. Income = yield × price.
- `explanation_th`: a one-sentence template string. An LLM call is optional here, so skip it to save time.

**Assets (`services/assets.py`)**
- Land = rai × price per rai. Equipment = straight-line depreciation from purchase_year/useful_life. Livestock = qty × unit value. Crops in field = expected harvest income × 0.8 (risk discount).
- `net_worth = total assets + cash + savings − debt`.

**App:** Harvest tab shows one card per plot: crop icon, countdown to harvest ("อีก 34 วัน"), yield range bar, income range in ฿. Assets tab shows a total value + net worth header, a breakdown by type (simple horizontal bars or a donut), then the list of items.

**Depends on:** T1.
**Done when:** both tabs show real API data, and `harvest.predict()` is importable by T2.
**Cut if behind:** assets list without the chart; fixed ±15% ranges.

**Agent prompt:**
> Read MASTER_PLAN.md §4 and T3. Implement api/app/services/harvest.py (predict function, importable) and services/assets.py plus their routers, using the formulas in T3 and seed data from app/data.py. Then build app/app/(tabs)/harvest.tsx and assets.tsx. Add pytest tests for yield, date and depreciation calculations.

---

### T4 — FairPrice Lens · *Tanishq · 0:15–3:45*

**Goal:** "The buyer with the highest price per kg isn't the best deal. Here's who actually pays you the most."

**Tanishq's job**
1. **0:15:** start Codex on **T4.1** (prompt in §6). While it runs, build the UI against `shared/mock/fairprice.json`.
2. `routers/fairprice.py`: load buyers from `data.py` → call `compare_offers()` from T4.1 → one short LLM call fills `summary_th` (fall back to a template string on error).
3. **Review Codex's PR properly:** run the tests, sanity-check one offer by hand, then merge.
4. **App (FairPrice tab):** crop picker + quantity input (in kg, with a helper showing tonnes) → "Compare" → ranked buyer cards. The best one is highlighted, with a stacked breakdown bar for each (gross → minus transport → minus fees → minus deductions = net), plus a callout: "เลือก [buyer] ได้เงินมากกว่า ฿X". Show a payment-delay badge.
5. **After 3:00:** Tanishq becomes **integration + demo lead**. Owns the demo script (§8), the backup video and the pitch slides.

**Depends on:** T1, T4.1.
**Done when:** entering Somchai's 6,000 kg of rice shows the "highest sticker price ≠ best deal" moment, with the right numbers.
**Cut if behind:** skip the LLM summary and use the template string.

**Agent prompt (for Tanishq's own agent, UI part):**
> Read MASTER_PLAN.md §4 and T4. Build app/app/(tabs)/fairprice.tsx: crop picker, quantity input, compare button, ranked buyer cards with a gross→net breakdown bar and best-deal callout, using POST /fairprice/compare via src/api/client.ts (mocks until the backend is ready). Then write api/app/routers/fairprice.py, which calls services/fairprice.compare_offers and adds a Thai summary via app/llm.py with a template fallback.

---

### T4.1 — FairPrice calculator engine · *Codex · supervised by Tanishq · 0:15–1:15*

Chosen for Codex because it's pure logic, needs no repo context, and is easy to verify with tests. **Paste §6 into Codex as-is.**

---

### T5 — AI Voice Agent (Thai) · *Ayush · 0:45–3:45*

**Goal:** Somchai taps 🎤, asks in Thai "ขายข้าวตอนนี้ดีไหม หรือรออีกเดือน?" ("Should I sell my rice now or wait a month?"), and hears a spoken answer grounded in his own data.

**Pipeline (kept simple on purpose)**
1. **App (`voice.tsx`):** hold-to-talk with `expo-audio` → record m4a → `POST /agent/voice`. Show a live transcript bubble + the reply bubble (chat style). **Speak the reply on-device with `expo-speech` (`language: "th-TH"`).** That means no TTS API and no audio streaming.
2. **Backend `routers/voice.py`:** `llm.transcribe(audio, lang="th")` → pass the text to `services/agent.py`.
3. **`services/agent.py`:** an LLM with **function/tool calling** over the existing services: `get_summary`, `get_harvest` (T3), `get_assets` (T3), `compare_prices` (T4), `get_insights` / `check_affordability` (T2). System prompt: answer in simple spoken Thai, under 3 sentences, always use real numbers from tools, never make up prices. The same agent backs `POST /agent/chat`.
4. **Text fallback:** a text input in the same modal that hits `/agent/chat`. If the mic fails on stage, type instead.
5. **Suggested-question chips** (in Thai) so the demo is one tap: sell now or wait? / which buyer is best? / can I afford a tractor? / how much should I save?

**Depends on:** T1 (`llm.py`), and T2/T3/T4 services (start with the mock JSON as tool outputs, then swap in the real ones as they merge).
**Done when:** the 3 demo questions in §8 get correct, spoken Thai answers on a real phone.
**Cut if behind:** chat only (text in, spoken reply out with `expo-speech`) + the suggestion chips. Still demos well.

**Agent prompt:**
> Read MASTER_PLAN.md §4 and T5. Implement api/app/services/agent.py: a tool-calling agent whose tools wrap the existing services (summary, harvest, assets, fairprice, insights, affordability; fall back to shared/mock JSON if a service isn't implemented yet). It answers in short spoken-style Thai, with an English translation field. Add routers for POST /agent/chat and POST /agent/voice (transcribe Thai audio via app/llm.py, then run the agent). Build app/app/voice.tsx with hold-to-talk recording (expo-audio), chat bubbles, Thai suggestion chips, a text fallback, and expo-speech th-TH playback.

---

## 6. Codex prompt — T4.1 (paste as-is)

```
You are implementing a pure-Python calculator module for a FastAPI project.
Work only in these files:
  api/app/services/fairprice.py
  api/tests/test_fairprice.py
Do not modify any other file. Python 3.11, use only the standard library + pydantic v2 + pytest.

## Context
Small-scale Thai farmers get offers from several buyers (mills, middlemen, cooperatives).
The highest price per kg is often NOT the best deal once transport, commission, fees,
quality deductions and payment delays are included. This module computes the real net
earnings for each offer and ranks them. Money is THB; round money values to whole baht
(round half up) only in the final output fields.

## Models (define in fairprice.py with pydantic)
Buyer: id: str, name: str, type: Literal["mill","middleman","cooperative"], crop: str,
  distance_km: float (>=0), offer_thb_per_kg: float (>0), commission_pct: float (0-100),
  fixed_fees_thb: float (>=0), quality_deduction_pct: float (0-100), days_to_payment: int (>=0)

CompareInput: crop: str, quantity_kg: float (>0), buyers: list[Buyer],
  transport_cost_per_km_thb: float = 12.0, truck_capacity_kg: float = 5000.0,
  round_trip: bool = True, monthly_interest_rate_pct: float = 1.5

OfferBreakdown: buyer_id, buyer_name, offer_thb_per_kg, gross_thb, transport_thb,
  commission_thb, fixed_fees_thb, quality_deduction_thb, payment_delay_cost_thb,
  net_thb, net_thb_per_kg (2 dp), days_to_payment, rank: int, reason_codes: list[str]

FairPriceResult: best_buyer_id: str, offers: list[OfferBreakdown] (sorted by rank),
  extra_vs_worst_thb: int, extra_vs_highest_headline_thb: int, summary_th: str = ""

## Function
def compare_offers(inp: CompareInput) -> FairPriceResult

## Rules
1. Only consider buyers whose crop == inp.crop. If none, raise ValueError("NO_BUYERS_FOR_CROP").
2. gross = offer_thb_per_kg * quantity_kg
3. quality_deduction = gross * quality_deduction_pct / 100
4. commission = (gross - quality_deduction) * commission_pct / 100
5. trips = ceil(quantity_kg / truck_capacity_kg)
   transport = trips * distance_km * transport_cost_per_km_thb * (2 if round_trip else 1)
6. payment_delay_cost = (gross - quality_deduction - commission) * (monthly_interest_rate_pct/100) * (days_to_payment / 30)
7. net = gross - quality_deduction - commission - fixed_fees - transport - payment_delay_cost
8. Rank by net descending. Tie-break: fewer days_to_payment, then shorter distance_km, then buyer id.
9. extra_vs_worst = net(rank 1) - net(last rank)
   extra_vs_highest_headline = net(rank 1) - net(buyer with the highest offer_thb_per_kg)
   (0 if the best buyer is also the highest headline price)
10. reason_codes (a buyer can have several):
   "HIGHEST_NET" for rank 1; "HIGHEST_HEADLINE_PRICE" for the max offer_thb_per_kg;
   "FAR_DISTANCE" if distance_km > 50; "SLOW_PAYMENT" if days_to_payment > 14;
   "HIGH_FEES" if commission + fixed_fees + quality_deduction > 5% of gross;
   "NET_NEGATIVE" if net < 0.

## Tests (pytest, at least 10)
- a hand-calculated single-buyer case checking every field
- the "trap" case: highest headline price buyer is far + slow payment and is NOT rank 1;
  check extra_vs_highest_headline_thb > 0 and reason codes
- trips rounding (e.g. 5001 kg with 5000 capacity = 2 trips)
- one_way vs round_trip transport
- tie-breaking order
- filtering by crop, and ValueError when no buyers match
- pydantic validation errors for quantity_kg <= 0 and negative distance
- zero distance / zero fees / zero days edge case
- NET_NEGATIVE case

Include a short module docstring explaining the formula. Make all tests pass with `pytest -q`.
Open a PR from branch t4.1-codex-fairprice.
```

---

## 7. `AGENTS.md` (T1 commits this at the repo root; also copy to `CLAUDE.md` / `.cursorrules` if your agent uses those)

```
# HarvestLens — rules for AI agents
- Read MASTER_PLAN.md first. Your human will tell you which task (T1–T5) you're on.
- Only edit files owned by your task (see MASTER_PLAN.md §2). If you need a shared
  file changed (shared/contracts.md, app/src/types.ts, api/app/models.py, api/app/llm.py),
  stop and tell your human instead of editing it.
- API shapes in shared/contracts.md are the source of truth. Never rename fields.
- All LLM calls go through api/app/llm.py. Never hardcode API keys.
- Every LLM-powered endpoint must have a fallback (cached or template). Default LLM timeout is 8s; the T5 agent uses one reply completion + STT with `AGENT_LLM_TIMEOUT_S` (~32s).
- Money: integer THB. Area: rai. Weight: kg. Dates: YYYY-MM-DD.
- User-facing text is Thai first (i18n/th.ts); English is secondary.
- Keep it simple: this is a 5-hour hackathon. No auth, no new infra, no extra libraries
  unless clearly needed.
- Before finishing: `pytest -q` in api/, `npx tsc --noEmit` in app/.
```

---

## 8. Demo script (≈3 min, Tanishq owns it)

1. **Hook (20s):** Thai smallholders often sell at the wrong time to the wrong buyer, and they have no clear view of their own finances.
2. **Home (40s):** Somchai's net worth, 6-month cashflow, and an insight card warning about the school-fees month, with a suggested monthly saving.
3. **Harvest (20s):** rice harvest in N days, income range.
4. **FairPrice (40s):** 6,000 kg of rice → the highest sticker-price buyer is ranked last; the cooperative pays ฿14,031 more net. *This is the wow moment.*
5. **Voice (40s):** tap 🎤 → "ขายข้าวตอนนี้ดีไหม หรือรออีกเดือน?" → spoken Thai answer using real numbers. Then the "can I afford a tractor?" chip.
6. **Close (20s):** Assets screen → impact + what's next (real price feeds, co-op partnerships, credit access using the asset profile).

**Backup plan:** record the full demo video at 4:30. Every AI call has a cached fallback. Keep the text-chat fallback ready if the venue's mic or noise kills voice.

---

## 9. Risks & mitigations

| Risk | Mitigation |
|---|---|
| LLM slow or down during the demo | 8s timeout (20s for agent) + cached/template fallback; warm the cache right before presenting |
| Thai STT struggles in a noisy room | Suggestion chips + text input; practise with the phone close to your mouth |
| Phone can't reach the API | Deployed Render URL (hit `/health` 2 min before to wake it); keep `USE_MOCKS=true` as a last resort |
| Merge conflicts | Folder ownership, small PRs, shared-file changes announced in chat |
| Supabase setup eats time | `USE_SEED_JSON=true` fallback; same data either way |
| Agents drifting from the contract | `AGENTS.md` + contracts.md as source of truth; a type check before every push |
| Scope creep | Feature freeze at 3:45, no exceptions |

---

## 10. Definition of done (whole project)

- [ ] All 4 tabs + the voice modal work on a real phone against the deployed API
- [ ] Demo script runs end to end twice in a row without anything failing
- [ ] Every AI feature degrades gracefully (fallbacks tested by killing the API key)
- [ ] The Codex PR (T4.1) is merged with passing tests (required for the hackathon)
- [ ] README has a one-paragraph pitch, a screenshot and run instructions
- [ ] Backup demo video recorded
