# HarvestLens — rules for AI agents
- Read MASTER_PLAN.md first. Your human will tell you which task (T1–T5) you're on.
- Only edit files owned by your task (see MASTER_PLAN.md §2). If you need a shared
  file changed (shared/contracts.md, app/src/types.ts, api/app/models.py, api/app/llm.py),
  stop and tell your human instead of editing it.
- API shapes in shared/contracts.md are the source of truth. Never rename fields.
- All LLM calls go through api/app/llm.py. Never hardcode API keys.
- Every LLM-powered endpoint must have a fallback (cached or template). Default LLM timeout is 8s; the T5 agent uses one reply completion + STT with `AGENT_LLM_TIMEOUT_S` (~32s). Agent returns 503/504 on LLM failure unless `USE_AGENT_FALLBACK=true`.
- Money: integer THB. Area: rai. Weight: kg. Dates: YYYY-MM-DD.
- User-facing text is Thai first (i18n/th.ts); English is secondary.
- Keep it simple: this is a 5-hour hackathon. No auth, no new infra, no extra libraries
  unless clearly needed.
- Before finishing: `pytest -q` in api/, `npx tsc --noEmit` in app/.
