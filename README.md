# HarvestLens

AI financial copilot for small-scale Thai farmers (hackathon).

**Monorepo:** Expo app (`app/`) + FastAPI (`api/`) + shared contracts/mocks (`shared/`) + Supabase SQL (`supabase/`).

Read [`MASTER_PLAN.md`](./MASTER_PLAN.md) and [`AGENTS.md`](./AGENTS.md) first.

## Quick start

### API (mocks / seed JSON)

```bash
cd api
python3 -m pip install -r requirements.txt
cp ../.env.example .env   # USE_SEED_JSON=true by default
uvicorn app.main:app --reload --port 8000
# http://localhost:8000/health → {"ok":true}
python3 -m pytest -q
```

### Expo app (mock mode)

```bash
cd app
cp .env.example .env      # EXPO_PUBLIC_USE_MOCKS=true
npm install
npx expo start --tunnel   # Expo Go on phone
npx tsc --noEmit
```

## Demo farmer

`demo-somchai` — jasmine rice + cassava in Ubon. Cash is tight vs February school fees; Bangkok mill has the highest sticker price but the Ubon co-op wins on net.

## Deploy (Render)

No Render credentials in this environment yet. Steps:

1. Create a **Web Service** from this repo (or use `api/render.yaml` Blueprint).
2. **Root Directory:** `api`
3. **Build:** `pip install -r requirements.txt`
4. **Start:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
5. Env: `USE_SEED_JSON=true` (optional: `OPENAI_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`)
6. Health check path: `/health`
7. Set `EXPO_PUBLIC_API_URL` on the app to the Render URL and `EXPO_PUBLIC_USE_MOCKS=false`.

## Supabase

Run `supabase/schema.sql` then `supabase/seed.sql` in the SQL editor, then set `USE_SEED_JSON=false` + URL/service key. Until then, seed JSON is enough.
