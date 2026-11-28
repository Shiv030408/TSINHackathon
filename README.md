# HarvestLens

AI financial copilot for small-scale Thai farmers.

## Pitch

Thai smallholders often sell at the wrong time to the wrong buyer and have no clear view of their finances. HarvestLens gives demo farmer Somchai (fictional; 15 rai jasmine rice + 8 rai cassava in Ubon Ratchathani, Isan) a bilingual Thai/English copilot: a 6-month cashflow with insight cards, harvest and income forecasts, an asset/net-worth overview, **FairPrice Lens**, which ranks buyers by real net income after transport, commission, fees, quality deductions and payment delay, and a Thai voice assistant grounded in his own numbers. Selling 6,000 kg of rice, the mill with the highest sticker price (฿15.8/kg, Bangkok Charoen Mill) ranks last; the Ubon co-op (฿14.2/kg) pays **฿14,031 more net** (฿81,540 vs ฿67,509).

## Screenshots

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/home.jpg" width="280" alt="Home: cashflow and insight cards"><br><b>Home</b></td>
    <td align="center"><img src="docs/screenshots/fairprice.jpg" width="280" alt="FairPrice Lens: buyers ranked by net income"><br><b>FairPrice Lens</b></td>
  </tr>
</table>

## Features

- **Home insights** (T2): 6-month cashflow and insight cards, e.g. cash is tight against February school fees.
- **Harvest prediction and assets** (T3): yield and income forecast per plot, plus an asset and net-worth overview. Seven crops, Thailand's most-planted by area (FAOSTAT 2024): jasmine rice, rubber, sugarcane, cassava, oil palm, maize and pineapple. Prices come from NABC daily farm-gate data and 15 years of FAOSTAT monthly prices; yields from FAOSTAT.
- **FairPrice Lens** (T4, calculator engine by Codex T4.1): buyers ranked by net income, with a per-buyer cost breakdown.
- **Voice/chat agent** (T5): hold-to-talk Thai assistant that answers from Somchai's own data.
- **EN/TH toggle**: the whole UI and the AI summaries switch between English and Thai.

Single-shot AI calls use an 8 s timeout; the voice/chat agent uses **~32 s** for one reply completion + Whisper (`AGENT_LLM_TIMEOUT_S`). Chat uses heuristic tools (no tool-select LLM round). Agent endpoints return 503/504 on LLM failure unless `USE_AGENT_FALLBACK=true`; other features still use cached/template fallbacks.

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

Check <http://localhost:8000/health> (returns `{"ok":true,"llm_configured":...}`). Run the tests with `python -m pytest -q`.

### App (Expo)

**iOS Simulator looks stale / missing Welcome + Apple chrome?** Use the hard-reset script (pulls `origin/main`, writes Render `app/.env`, clears `.expo`, `npx expo start -c` — then press `i`):

```bash
./scripts/run-ios-sim.sh
```

Verify checklist: [`docs/ios-sim-checklist.md`](./docs/ios-sim-checklist.md) (Welcome **"Let's set up your farm."**, Apple `#F2F2F7` chrome). Do **not** open `tj/HarvestLens.xcodeproj` for the Expo UI.

```powershell
cd app
npm install
copy .env.example .env        # EXPO_PUBLIC_USE_MOCKS=false (hits the API)
npx expo start                # scan the QR code with Expo Go
```

To hit a **deployed** API from Expo Go (no LAN IP), set in `app/.env`:

```
EXPO_PUBLIC_USE_MOCKS=false
EXPO_PUBLIC_API_URL=https://<service>.onrender.com
```

For a **local** API from a phone on the same Wi-Fi: `EXPO_PUBLIC_API_URL=http://<your-laptop-LAN-IP>:8000` (`localhost` does not work from a phone). Prefer Render for demos; see [`api/RENDER.md`](./api/RENDER.md). Typecheck with `npx tsc --noEmit`.

- Expo reads `.env` only at startup: after changing it, restart with `npx expo start -c`.
- Web: `app.json` uses `web.output: "server"`, so in dev the web build only renders static HTML. To try it in a browser locally, temporarily set it to `"single"` (don't commit that).

### Live voice/chat (real OpenAI) — Ayush checklist

Put the key in **`api/.env`** (not only the empty root `.env.example`). Env is loaded by absolute path, so cwd does not matter, but **restart uvicorn after editing**.

```bash
# api/.env
cat > api/.env <<'EOF'
LLM_PROVIDER=openai
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o-mini
USE_AGENT_FALLBACK=false
USE_SEED_JSON=true
AGENT_LLM_TIMEOUT_S=32
EOF

cd api && uvicorn app.main:app --reload --port 8000

# Expect llm_configured: true
curl -s http://127.0.0.1:8000/health
curl -s http://127.0.0.1:8000/agent/status

# Expect "source":"llm" (not fallback)
curl -s http://127.0.0.1:8000/agent/chat \
  -H 'Content-Type: application/json' \
  -d '{"farmer_id":"demo-somchai","message":"ขายข้าวตอนนี้ดีไหม หรือรออีกเดือน?","prefer_lang":"th"}'

# App — must hit the API, not bundled mocks
cd ../app
cp .env.example .env
# EXPO_PUBLIC_USE_MOCKS=false
# EXPO_PUBLIC_API_URL=http://127.0.0.1:8000   # or laptop LAN IP on a phone
npx expo start -c
```

Without a key and without `USE_AGENT_FALLBACK=true`, `/agent/chat` and `/agent/voice` return **HTTP 503**. With the key set, text chat and hold-to-talk both go through Whisper STT (voice) + tool-calling OpenAI (`source: "llm"`).
## Deploy (Render)

Step-by-step (Blueprint or manual Web Service, env vars, Expo): see **[`api/RENDER.md`](./api/RENDER.md)**.

Short version:

1. Render dashboard → **New → Blueprint** → connect `Shiv030408/TSINHackathon` (uses root `render.yaml`), **or** **New → Web Service** with **Root Directory** `api`.
2. Build: `pip install -r requirements.txt` · Start: `uvicorn app.main:app --host 0.0.0.0 --port $PORT` · Health: `/health` · Python 3.12.
3. Set **`OPENAI_API_KEY`** in the dashboard (never in git). Blueprint already sets `USE_SEED_JSON=true`, `LLM_PROVIDER=openai`, `OPENAI_MODEL=gpt-4o-mini`, `AGENT_LLM_TIMEOUT_S=32`, `USE_AGENT_FALLBACK=false`.
4. After deploy: `curl -sS https://<service>.onrender.com/health` (cold start ~30–60s).
5. In `app/.env`: `EXPO_PUBLIC_API_URL=https://<service>.onrender.com` and `EXPO_PUBLIC_USE_MOCKS=false`, then `cd app && npx expo start -c --tunnel`.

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
