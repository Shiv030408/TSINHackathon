"""Pytest defaults: allow agent template fallback so unit tests stay offline."""

from __future__ import annotations

import os
import tempfile

# Existing T5 tests expect canned replies without a live OpenAI key.
# Force (don't setdefault) so a root .env.example value cannot disable fallback in CI.
os.environ["USE_AGENT_FALLBACK"] = "true"

# Never read/write the real api/app/cache/userdata.json from tests: a developer's
# saved edits would otherwise change seed-based assertions.
os.environ["USERDATA_PATH"] = os.path.join(
    tempfile.mkdtemp(prefix="harvestlens-tests-"), "userdata.json"
)
