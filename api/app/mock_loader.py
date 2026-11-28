"""Load JSON stubs from shared/mock/."""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

MOCK_DIR = Path(__file__).resolve().parents[2] / "shared" / "mock"


@lru_cache(maxsize=32)
def load_mock(name: str) -> Any:
    path = MOCK_DIR / name
    with path.open(encoding="utf-8") as f:
        return json.load(f)
