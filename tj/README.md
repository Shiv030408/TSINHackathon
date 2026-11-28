# TJ — T2 Financial Insights

This contribution implements the T2 financial insights feature in the HarvestLens app:

- `../api/app/services/insights.py` builds the deterministic six-month cashflow, prepares facts for Thai/English insight cards, caches the last good response, and checks purchase affordability.
- `../api/app/routers/insights.py` serves `GET /insights/{farmer_id}` and `POST /insights/{farmer_id}/afford`.
- `../api/tests/test_insights.py` covers projection arithmetic, recurring and upcoming items, harvest income, affordability outcomes, and cache fallback.
- `../app/app/(tabs)/index.tsx` renders the Home dashboard, cashflow chart, insight cards, and affordability form.

The implementation follows the contracts in `../shared/contracts.md`; the runtime files stay in their normal app/API locations so the feature is part of the running product.
