# HarvestLens

AI financial copilot for small-scale Thai farmers.

## Pitch

Thai smallholders often sell at the wrong time to the wrong buyer and have no clear view of their finances. HarvestLens gives demo farmer Somchai (fictional; 15 rai jasmine rice + 8 rai cassava in Ubon Ratchathani, Isan) a bilingual Thai/English copilot: a 6-month cashflow with insight cards, harvest and income forecasts, an asset/net-worth overview, **FairPrice Lens**, which ranks buyers by real net income after transport, commission, fees, quality deductions and payment delay, and a Thai voice assistant grounded in his own numbers. Selling 6,000 kg of rice, the mill with the highest sticker price (฿15.8/kg, Bangkok Charoen Mill) ranks last; the Ubon co-op (฿14.2/kg) pays **฿14,802 more net** (฿81,461 vs ฿66,659).

## Screenshots

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/home.jpg" width="280" alt="Home: cashflow and insight cards"><br><b>Home</b></td>
    <td align="center"><img src="docs/screenshots/fairprice.jpg" width="280" alt="FairPrice Lens: buyers ranked by net income"><br><b>FairPrice Lens</b></td>
  </tr>
</table>

## Features

- **Home insights** (T2): 6-month cashflow and insight cards, e.g. cash is tight against February school fees.
- **Harvest prediction and assets** (T3): yield and income forecast per plot, plus an asset and net-worth overview.
- **FairPrice Lens** (T4, calculator engine by Codex T4.1): buyers ranked by net income, with a per-buyer cost breakdown.
- **Voice/chat agent** (T5): hold-to-talk Thai assistant that answers from Somchai's own data.
- **EN/TH toggle**: the whole UI and the AI summaries switch between English and Thai.

Every AI call has an 8 s timeout and falls back to cached or template text, so the full demo works without any API keys.

## Tech stack

Expo (React Native, TypeScript, expo-router) · FastAPI (Python 3.11) · Supabase or seed JSON · one LLM provider (OpenAI or Gemini) behind `api/app/llm.py`

## Run it locally

Commands are for PowerShell on Windows (the bash equivalent of `copy` is `cp`).

### API

```powershell
cd api
python -m pip install -r requirements.txt
copy ..\.env.example .env     # USE_SEED_JSON=true by default; add OPENAI_API_KEY for live LLM
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Check <http://localhost:8000/health> (returns `{"ok":true}`). Run the tests with `python -m pytest -q`.

### App (Expo)

```powershell
cd app
npm install
copy .env.example .env        # EXPO_PUBLIC_USE_MOCKS=true: mock mode, no API needed
npx expo start                # scan the QR code with Expo Go
```

To use the local API instead of mocks, set these in `app/.env`:

```
EXPO_PUBLIC_USE_MOCKS=false
EXPO_PUBLIC_API_URL=http://<your-laptop-LAN-IP>:8000
```

The phone and laptop must be on the same Wi-Fi; `localhost` does not work from a phone. If the Wi-Fi blocks device-to-device traffic, use `npx expo start --tunnel`. Typecheck with `npx tsc --noEmit`.

- Expo reads `.env` only at startup: after changing it, restart with `npx expo start -c`.
- Web: `app.json` uses `web.output: "server"`, so in dev the web build only renders static HTML. To try it in a browser locally, temporarily set it to `"single"` (don't commit that).

## Deploy (Render)

1. Create a **Web Service** from this repo, or use the `api/render.yaml` Blueprint.
2. **Root Directory:** `api`
3. **Build command:** `pip install -r requirements.txt`
4. **Start command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
5. **Env:** `USE_SEED_JSON=true` (optional: `LLM_PROVIDER`, `OPENAI_API_KEY` or `GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`)
6. **Health check path:** `/health`
7. In the app, set `EXPO_PUBLIC_API_URL` to the Render URL and `EXPO_PUBLIC_USE_MOCKS=false`.

## Supabase (optional)

Seed JSON is enough for the demo. To use Supabase, run `supabase/schema.sql` and then `supabase/seed.sql` in the SQL editor, then set `USE_SEED_JSON=false` plus `SUPABASE_URL` and `SUPABASE_SERVICE_KEY` in `api/.env`.

## Project structure

```
app/        Expo app (expo-router screens in app/app, shared code in app/src)
api/        FastAPI backend (routers, services, llm.py, seed.json, tests)
shared/     contracts.md (API contract) + mock/ (JSON mocks used by app and API)
supabase/   schema.sql + seed.sql
docs/       screenshots
```

See [`MASTER_PLAN.md`](./MASTER_PLAN.md) for the plan and [`AGENTS.md`](./AGENTS.md) for contributor and agent rules.

## Team

| Track | Owner | Area |
|---|---|---|
| T1 | Ayush | Foundation + voice |
| T2 | TJ | Insights |
| T3 | Shiv | Harvest and assets |
| T4 | Tanishq | FairPrice Lens, demo |
| T4.1 | Codex | FairPrice calculator engine |
