"""Single LLM wrapper used by every feature task.

complete() and transcribe() are stubs-safe: without API keys they return
empty/template responses so local demos never crash.

Env files are loaded from absolute paths next to this package so the
working directory (uvicorn, pytest, Render) does not matter.
"""

from __future__ import annotations

import json
import logging
import os
from pathlib import Path
from typing import Any

from dotenv import load_dotenv

logger = logging.getLogger(__name__)

# api/app/llm.py → parents[1] = api/, parents[2] = repo root
_API_DIR = Path(__file__).resolve().parents[1]
_ROOT_DIR = _API_DIR.parent

# Prefer api/.env; then fill missing keys from repo-root .env
load_dotenv(_API_DIR / ".env")
load_dotenv(_ROOT_DIR / ".env")
# Optional documented defaults file (empty keys) — only fills still-missing names
load_dotenv(_ROOT_DIR / ".env.example")

# Default for single-shot features (insights, FairPrice summary). Agent overrides.
LLM_TIMEOUT_S = float(os.getenv("LLM_TIMEOUT_S", "8") or "8")
# Tool-select + reply (and STT) need headroom; 8s often forces silent fallback.
AGENT_LLM_TIMEOUT_S = float(os.getenv("AGENT_LLM_TIMEOUT_S", "20") or "20")


def provider_name() -> str:
    return os.getenv("LLM_PROVIDER", "openai").lower()


def _provider() -> str:
    return provider_name()


def llm_configured() -> bool:
    """True when the active provider has an API key set (never returns the secret)."""
    if _provider() == "gemini":
        return bool(os.getenv("GEMINI_API_KEY", "").strip())
    return bool(os.getenv("OPENAI_API_KEY", "").strip())


def agent_fallback_allowed() -> bool:
    """Canned/template agent replies only when explicitly opted in."""
    return os.getenv("USE_AGENT_FALLBACK", "").strip().lower() in {
        "1",
        "true",
        "yes",
    }


def complete(
    prompt: str,
    json_schema: dict[str, Any] | None = None,
    *,
    system: str | None = None,
    timeout: float | None = None,
) -> str:
    """Chat completion. Returns text (or JSON string if schema given).

    Falls back to "{}" / empty string when no API key is configured or the
    call fails / times out. Default timeout is LLM_TIMEOUT_S (8s); the agent
    passes AGENT_LLM_TIMEOUT_S (20s) for tool-calling.
    """
    empty = "{}" if json_schema else ""
    provider = _provider()
    wait = LLM_TIMEOUT_S if timeout is None else timeout
    if not llm_configured():
        logger.info(
            "llm.complete skipped: no API key for provider=%s (set OPENAI_API_KEY or GEMINI_API_KEY)",
            provider,
        )
        return empty
    try:
        if provider == "gemini":
            result = _complete_gemini(
                prompt, json_schema, system=system, timeout=wait
            )
        else:
            result = _complete_openai(
                prompt, json_schema, system=system, timeout=wait
            )
        if not (result or "").strip():
            logger.warning(
                "llm.complete returned empty content (provider=%s); callers should use fallback",
                provider,
            )
            return empty
        return result
    except Exception:
        logger.exception(
            "llm.complete failed (provider=%s, timeout=%ss); returning empty for fallback",
            provider,
            wait,
        )
        return empty


def transcribe(
    audio_bytes: bytes,
    lang: str = "th",
    *,
    timeout: float | None = None,
) -> str:
    """Speech-to-text. Returns "" when unavailable."""
    if not audio_bytes:
        return ""
    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    if not api_key:
        logger.info("llm.transcribe skipped: OPENAI_API_KEY not set")
        return ""
    wait = AGENT_LLM_TIMEOUT_S if timeout is None else timeout
    try:
        import httpx

        with httpx.Client(timeout=wait) as client:
            files = {"file": ("audio.m4a", audio_bytes, "audio/mp4")}
            data = {"model": "whisper-1", "language": lang}
            resp = client.post(
                "https://api.openai.com/v1/audio/transcriptions",
                headers={"Authorization": f"Bearer {api_key}"},
                files=files,
                data=data,
            )
            resp.raise_for_status()
            return resp.json().get("text", "")
    except Exception:
        logger.exception("llm.transcribe failed (timeout=%ss)", wait)
        return ""


def _complete_openai(
    prompt: str,
    json_schema: dict[str, Any] | None,
    *,
    system: str | None,
    timeout: float,
) -> str:
    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    if not api_key:
        return "{}" if json_schema else ""

    import httpx

    messages = []
    if system:
        messages.append({"role": "system", "content": system})
    messages.append({"role": "user", "content": prompt})

    body: dict[str, Any] = {
        "model": os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
        "messages": messages,
        "temperature": 0.2,
    }
    if json_schema:
        body["response_format"] = {"type": "json_object"}

    with httpx.Client(timeout=timeout) as client:
        resp = client.post(
            "https://api.openai.com/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            content=json.dumps(body),
        )
        resp.raise_for_status()
        return resp.json()["choices"][0]["message"]["content"] or ""


def _complete_gemini(
    prompt: str,
    json_schema: dict[str, Any] | None,
    *,
    system: str | None,
    timeout: float,
) -> str:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return "{}" if json_schema else ""

    import httpx

    text = prompt if not system else f"{system}\n\n{prompt}"
    if json_schema:
        text += "\n\nRespond with JSON only."

    model = os.getenv("GEMINI_MODEL", "gemini-1.5-flash")
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{model}:generateContent?key={api_key}"
    )
    body = {"contents": [{"parts": [{"text": text}]}]}

    with httpx.Client(timeout=timeout) as client:
        resp = client.post(url, json=body)
        resp.raise_for_status()
        parts = resp.json()["candidates"][0]["content"]["parts"]
        return parts[0].get("text", "") or ""
