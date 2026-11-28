"""Single LLM wrapper used by every feature task.

complete() and transcribe() are stubs-safe: without API keys they return
empty/template responses so local demos never crash.
"""

from __future__ import annotations

import json
import os
from typing import Any

from dotenv import load_dotenv

load_dotenv()

LLM_TIMEOUT_S = 8.0


def _provider() -> str:
    return os.getenv("LLM_PROVIDER", "openai").lower()


def complete(
    prompt: str,
    json_schema: dict[str, Any] | None = None,
    *,
    system: str | None = None,
) -> str:
    """Chat completion. Returns text (or JSON string if schema given).

    Falls back to "{}" / empty string when no API key is configured or the
    call fails / times out (>8s).
    """
    provider = _provider()
    try:
        if provider == "gemini":
            return _complete_gemini(prompt, json_schema, system=system)
        return _complete_openai(prompt, json_schema, system=system)
    except Exception:
        return "{}" if json_schema else ""


def transcribe(audio_bytes: bytes, lang: str = "th") -> str:
    """Speech-to-text. Returns "" when unavailable."""
    if not audio_bytes:
        return ""
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        return ""
    try:
        import httpx

        with httpx.Client(timeout=LLM_TIMEOUT_S) as client:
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
        return ""


def _complete_openai(
    prompt: str,
    json_schema: dict[str, Any] | None,
    *,
    system: str | None,
) -> str:
    api_key = os.getenv("OPENAI_API_KEY")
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

    with httpx.Client(timeout=LLM_TIMEOUT_S) as client:
        resp = client.post(
            "https://api.openai.com/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            content=json.dumps(body),
        )
        resp.raise_for_status()
        return resp.json()["choices"][0]["message"]["content"]


def _complete_gemini(
    prompt: str,
    json_schema: dict[str, Any] | None,
    *,
    system: str | None,
) -> str:
    api_key = os.getenv("GEMINI_API_KEY")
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

    with httpx.Client(timeout=LLM_TIMEOUT_S) as client:
        resp = client.post(url, json=body)
        resp.raise_for_status()
        parts = resp.json()["candidates"][0]["content"]["parts"]
        return parts[0].get("text", "")
