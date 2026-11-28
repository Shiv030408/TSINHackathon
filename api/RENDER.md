# Deploy HarvestLens API on Render

Public HTTPS so Expo Go on a phone does not need your Mac/LAN IP.

Free tier cold starts are normal: first request after idle can take **~30–60 seconds**. Hit `/health` once before the demo to wake the service.

CORS is open (`allow_origins=["*"]`) for the hackathon so Expo Go / any origin works.

## Option A — Blueprint (preferred)

1. Open [https://dashboard.render.com](https://dashboard.render.com) and sign in (GitHub).
2. **New +** → **Blueprint**.
3. Connect the repo **`Shiv030408/TSINHackathon`** (branch `main` after this PR merges).
4. Render should detect root `render.yaml`. Review service **`harvestlens-api`**.
5. Under env vars, set **`OPENAI_API_KEY`** (paste your key). Leave the other Blueprint defaults:
   - `LLM_PROVIDER=openai`
   - `OPENAI_MODEL=gpt-4o-mini`
   - `AGENT_LLM_TIMEOUT_S=32`
   - `USE_AGENT_FALLBACK=false`
   - `USE_SEED_JSON=true`
6. Apply / create. Wait until the deploy is **Live**.
7. Copy the service URL, e.g. `https://harvestlens-api.onrender.com` (exact subdomain is assigned by Render).

## Option B — Manual Web Service

1. **New +** → **Web Service**.
2. Connect **`Shiv030408/TSINHackathon`**, branch **`main`**.
3. Settings:
   - **Root Directory:** `api`
   - **Runtime:** Python 3
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - **Health Check Path:** `/health`
4. Add the same env vars as Option A (set `OPENAI_API_KEY` in the dashboard only).
5. Deploy → copy the HTTPS URL when Live.

## Env vars (dashboard only — never commit secrets)

| Key | Value | Notes |
|---|---|---|
| `OPENAI_API_KEY` | *(secret)* | Required for live LLM / Whisper STT |
| `ELEVENLABS_API_KEY` | *(secret)* | Spoken EN+TH replies via ElevenLabs TTS — set in Render dashboard (`sync: false` in `render.yaml`); never commit |
| `LLM_PROVIDER` | `openai` | Or `gemini` + `GEMINI_API_KEY` |
| `OPENAI_MODEL` | `gpt-4o-mini` | |
| `AGENT_LLM_TIMEOUT_S` | `32` | Agent chat + Whisper |
| `USE_AGENT_FALLBACK` | `false` | `true` only for offline canned replies |
| `USE_SEED_JSON` | `true` | Skip Supabase; use `api/app/seed.json` |
| `SUPABASE_URL` / `SUPABASE_SERVICE_KEY` | optional | Only if `USE_SEED_JSON=false` |

## Verify

```bash
# Cold start may take 30–60s the first time
curl -sS https://<service>.onrender.com/health
# Expect: {"ok":true,"llm_configured":true}  (true once OPENAI_API_KEY is set)
```

## Point Expo at Render

Live service: **`https://harvestlens-api-3rqn.onrender.com`**.

`app/.env.example` and `app/src/api/client.ts` already default to that URL — no laptop / LAN API. Optional `app/.env` (do not commit):

```
EXPO_PUBLIC_API_URL=https://harvestlens-api-3rqn.onrender.com
EXPO_PUBLIC_USE_MOCKS=false
```

Then:

```bash
cd app
npx expo start -c --tunnel
```

Restart Expo after every `.env` change (`-c` clears the cache).
