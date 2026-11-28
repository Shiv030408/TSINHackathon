"""Pytest defaults: allow agent template fallback so unit tests stay offline."""

from __future__ import annotations

import os

# Existing T5 tests expect canned replies without a live OpenAI key.
# Force (don't setdefault) so a root .env.example value cannot disable fallback in CI.
os.environ["USE_AGENT_FALLBACK"] = "true"
