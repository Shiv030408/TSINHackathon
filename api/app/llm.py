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

# Prefer api/.env; then fill missing keys from repo-root .env.
# Never override real process env (Render dashboard secrets must win).
load_dotenv(_API_DIR / ".env", override=False)
load_dotenv(_ROOT_DIR / ".env", override=False)
# Documented defaults only — skip blank secret placeholders so an empty
# ELEVENLABS_API_KEY= in .env.example cannot mask a real Render value.
from dotenv import dotenv_values as _dotenv_values

for _k, _v in (_dotenv_values(_ROOT_DIR / ".env.example") or {}).items():
    if _v and _k not in os.environ:
        os.environ[_k] = _v

# Default for single-shot features (insights, FairPrice summary). Agent overrides.
LLM_TIMEOUT_S = float(os.getenv("LLM_TIMEOUT_S", "8") or "8")
# One agent reply completion (+ STT). Keep ≤~35s so chat feels live; override via env.
AGENT_LLM_TIMEOUT_S = float(os.getenv("AGENT_LLM_TIMEOUT_S", "32") or "32")


class LlmError(RuntimeError):
    """Provider call failed while an API key was configured."""


class LlmTimeoutError(LlmError):
    """httpx read/connect timeout talking to the LLM provider."""


def provider_name() -> str:
    return os.getenv("LLM_PROVIDER", "openai").lower()


def _provider() -> str:
    return provider_name()


def gemini_configured() -> bool:
    """True when GEMINI_API_KEY is set (vision / records extract). Never returns the secret."""
    return bool(os.getenv("GEMINI_API_KEY", "").strip())


def llm_configured() -> bool:
    """True when the active provider has an API key set (never returns the secret)."""
    if _provider() == "gemini":
        return gemini_configured()
    return bool(os.getenv("OPENAI_API_KEY", "").strip())


def agent_fallback_allowed() -> bool:
    """Canned/template agent replies only when explicitly opted in."""
    return os.getenv("USE_AGENT_FALLBACK", "").strip().lower() in {
        "1",
        "true",
        "yes",
    }


def elevenlabs_configured() -> bool:
    """True when ELEVENLABS_API_KEY is set (never returns the secret)."""
    return bool(os.getenv("ELEVENLABS_API_KEY", "").strip())


# Premade ElevenLabs voices only — free-tier API rejects Voice Library IDs (HTTP 402)
# and unknown IDs (404). Rachel/Lily were failing on Render (402 / 404).
# George (EN) + Alice (TH) are official premade multilingual-capable voices.
_DEFAULT_VOICE_EN = "JBFqnCBsd6RMkjVDRZzb"  # George
_DEFAULT_VOICE_TH = "Xb7hH8MSUJpSbSDYk0k2"  # Alice
_FALLBACK_VOICE = "pNInz6obpgDQGcFmaJgB"  # Adam (premade backup)
# Flash has a larger free-tier character budget than multilingual_v2.
_DEFAULT_TTS_MODEL = "eleven_flash_v2_5"


# TTS often needs longer than the 8s single-shot LLM budget.
TTS_TIMEOUT_S = float(os.getenv("TTS_TIMEOUT_S", "20") or "20")


def _eleven_voices(lang: str) -> list[str]:
    """Ordered voice IDs to try (primary then premade fallback)."""
    voice_en = os.getenv("ELEVENLABS_VOICE_ID_EN", "").strip() or _DEFAULT_VOICE_EN
    voice_th = os.getenv("ELEVENLABS_VOICE_ID_TH", "").strip() or _DEFAULT_VOICE_TH
    primary = voice_en if lang == "en" else voice_th
    voices = [primary]
    if _FALLBACK_VOICE not in voices:
        voices.append(_FALLBACK_VOICE)
    return voices


def synthesize(
    text: str,
    lang: str = "th",
    *,
    timeout: float | None = None,
    raise_on_error: bool = False,
) -> bytes:
    """ElevenLabs TTS. Returns mp3 bytes, or empty bytes when unavailable.

    Separate voices for EN vs TH via ELEVENLABS_VOICE_ID_EN / _TH.
    Retries a premade backup voice on HTTP 402 (paid/library) or 404.
    """
    cleaned = (text or "").strip()
    if not cleaned:
        return b""
    api_key = os.getenv("ELEVENLABS_API_KEY", "").strip()
    if not api_key:
        logger.info("llm.synthesize skipped: ELEVENLABS_API_KEY not set")
        if raise_on_error:
            raise LlmError("ELEVENLABS_API_KEY not configured")
        return b""

    model = os.getenv("ELEVENLABS_MODEL_ID", "").strip() or _DEFAULT_TTS_MODEL
    wait = TTS_TIMEOUT_S if timeout is None else timeout
    voices = _eleven_voices(lang)
    last_err = ""

    try:
        import httpx

        body = {
            "text": cleaned,
            "model_id": model,
            "voice_settings": {
                "stability": 0.45,
                "similarity_boost": 0.75,
            },
        }
        with httpx.Client(timeout=httpx.Timeout(wait)) as client:
            for i, voice_id in enumerate(voices):
                url = f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}"
                resp = client.post(
                    url,
                    headers={
                        "xi-api-key": api_key,
                        "Content-Type": "application/json",
                        "Accept": "audio/mpeg",
                    },
                    json=body,
                )
                if resp.status_code in (402, 404) and i + 1 < len(voices):
                    snippet = (resp.text or "")[:160].replace(api_key, "***")
                    logger.warning(
                        "llm.synthesize voice=%s HTTP %s — retrying premade fallback: %s",
                        voice_id,
                        resp.status_code,
                        snippet,
                    )
                    last_err = f"HTTP {resp.status_code} voice={voice_id}"
                    continue
                if resp.status_code >= 400:
                    snippet = (resp.text or "")[:180].replace(api_key, "***")
                    logger.error(
                        "llm.synthesize ElevenLabs HTTP %s voice=%s model=%s: %s",
                        resp.status_code,
                        voice_id,
                        model,
                        snippet,
                    )
                    if resp.status_code == 402:
                        raise LlmError(
                            "ElevenLabs 402: free tier blocked this voice or quota "
                            "exhausted — use a premade voice ID or top up credits"
                        )
                    if resp.status_code == 404:
                        raise LlmError(
                            f"ElevenLabs 404: voice_id not found ({voice_id})"
                        )
                    resp.raise_for_status()
                audio = resp.content or b""
                if not audio:
                    logger.warning("llm.synthesize returned empty audio")
                    if raise_on_error:
                        raise LlmError("ElevenLabs returned empty audio")
                    return b""
                return audio
        if raise_on_error:
            raise LlmError(f"TTS failed after voice retries ({last_err})")
        return b""
    except LlmError:
        raise
    except Exception as exc:
        logger.exception("llm.synthesize failed (lang=%s, timeout=%ss)", lang, wait)
        if raise_on_error:
            if _is_timeout(exc):
                raise LlmTimeoutError(f"TTS timed out after {wait}s") from exc
            msg = str(exc).replace(api_key, "***")[:240]
            raise LlmError(f"TTS failed: {msg}") from exc
        return b""


def synthesize_openai(
    text: str,
    lang: str = "th",
    *,
    timeout: float | None = None,
    raise_on_error: bool = False,
) -> bytes:
    """OpenAI TTS fallback (nova/onyx) when ElevenLabs is blocked/out of quota."""
    cleaned = (text or "").strip()
    if not cleaned:
        return b""
    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    if not api_key:
        if raise_on_error:
            raise LlmError("OPENAI_API_KEY not configured for TTS fallback")
        return b""
    wait = TTS_TIMEOUT_S if timeout is None else timeout
    # Separate-ish voices: shimmer ~ softer (TH), onyx ~ deeper (EN)
    voice = "onyx" if lang == "en" else "nova"
    try:
        import httpx

        with httpx.Client(timeout=httpx.Timeout(wait)) as client:
            resp = client.post(
                "https://api.openai.com/v1/audio/speech",
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": os.getenv("OPENAI_TTS_MODEL", "tts-1").strip() or "tts-1",
                    "input": cleaned,
                    "voice": voice,
                    "response_format": "mp3",
                },
            )
            if resp.status_code >= 400:
                snippet = (resp.text or "")[:180].replace(api_key, "***")
                logger.error("llm.synthesize_openai HTTP %s: %s", resp.status_code, snippet)
                resp.raise_for_status()
            return resp.content or b""
    except Exception as exc:
        logger.exception("llm.synthesize_openai failed (lang=%s)", lang)
        if raise_on_error:
            if _is_timeout(exc):
                raise LlmTimeoutError(f"OpenAI TTS timed out after {wait}s") from exc
            raise LlmError(f"OpenAI TTS failed: {str(exc).replace(api_key, '***')[:200]}") from exc
        return b""


def _is_timeout(exc: BaseException) -> bool:
    name = type(exc).__name__
    if "Timeout" in name or "timeout" in str(exc).lower():
        return True
    try:
        import httpx

        return isinstance(exc, httpx.TimeoutException)
    except Exception:
        return False


def complete(
    prompt: str,
    json_schema: dict[str, Any] | None = None,
    *,
    system: str | None = None,
    timeout: float | None = None,
    raise_on_error: bool = False,
) -> str:
    """Chat completion. Returns text (or JSON string if schema given).

    By default falls back to "{}" / empty string when no API key is configured
    or the call fails / times out (insights / FairPrice keep working offline).

    When raise_on_error=True and a key is configured, timeouts raise
    LlmTimeoutError and other failures raise LlmError (agent uses this).
    Default timeout is LLM_TIMEOUT_S (8s); the agent passes AGENT_LLM_TIMEOUT_S.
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
    except Exception as exc:
        logger.exception(
            "llm.complete failed (provider=%s, timeout=%ss)",
            provider,
            wait,
        )
        if raise_on_error:
            if _is_timeout(exc):
                raise LlmTimeoutError(
                    f"LLM timed out after {wait}s (provider={provider})"
                ) from exc
            raise LlmError(f"LLM call failed (provider={provider}): {exc}") from exc
        return empty


def transcribe(
    audio_bytes: bytes,
    lang: str | None = None,
    *,
    timeout: float | None = None,
    raise_on_error: bool = False,
) -> str:
    """Speech-to-text. Returns "" when unavailable unless raise_on_error.

    When ``lang`` is None, Whisper auto-detects (Thai or English mic input).
    Pass ``"th"`` / ``"en"`` only to force a single language.
    """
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
            data: dict[str, str] = {"model": "whisper-1"}
            # Omit language → Whisper auto-detects EN/TH (and others).
            if lang in ("en", "th"):
                data["language"] = lang
            resp = client.post(
                "https://api.openai.com/v1/audio/transcriptions",
                headers={"Authorization": f"Bearer {api_key}"},
                files=files,
                data=data,
            )
            resp.raise_for_status()
            return resp.json().get("text", "")
    except Exception as exc:
        logger.exception("llm.transcribe failed (timeout=%ss)", wait)
        if raise_on_error:
            if _is_timeout(exc):
                raise LlmTimeoutError(f"STT timed out after {wait}s") from exc
            raise LlmError(f"STT failed: {exc}") from exc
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

    # Align connect/read/write/pool with the call budget (httpx default read was the culprit).
    with httpx.Client(timeout=httpx.Timeout(timeout)) as client:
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

    url = _gemini_url()
    body: dict[str, Any] = {"contents": [{"parts": [{"text": text}]}]}
    if json_schema:
        body["generationConfig"] = {"responseMimeType": "application/json"}

    with httpx.Client(timeout=httpx.Timeout(timeout)) as client:
        resp = client.post(url, json=body, headers=_gemini_headers(api_key))
        resp.raise_for_status()
        return _gemini_text(resp.json())


# gemini-1.5-flash (the old default) was shut down in Sept 2025 and every call
# to it fails. Override with GEMINI_MODEL.
GEMINI_DEFAULT_MODEL = "gemini-3.6-flash"


def _gemini_url() -> str:
    model = os.getenv("GEMINI_MODEL", "").strip() or GEMINI_DEFAULT_MODEL
    return f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"


def _gemini_headers(api_key: str) -> dict[str, str]:
    # Key in a header, not "?key=" in the URL: httpx errors (logged by
    # logger.exception and copied into LlmError) include the full URL.
    return {"x-goog-api-key": api_key, "Content-Type": "application/json"}


def _gemini_text(payload: dict[str, Any]) -> str:
    """Join the answer's text parts (newer models may split them; skip thoughts)."""
    parts = payload["candidates"][0]["content"].get("parts") or []
    return "".join(p.get("text", "") for p in parts if not p.get("thought")) or ""


def complete_vision(
    prompt: str,
    *,
    image_bytes: bytes,
    mime_type: str = "image/jpeg",
    json_schema: dict[str, Any] | None = None,
    system: str | None = None,
    timeout: float | None = None,
    raise_on_error: bool = False,
) -> str:
    """Gemini multimodal completion for receipt / offer photos.

    Uses GEMINI_API_KEY (independent of LLM_PROVIDER). Returns "{}" / "" when
    the key is missing unless raise_on_error=True.
    """
    empty = "{}" if json_schema else ""
    wait = LLM_TIMEOUT_S if timeout is None else timeout
    if not gemini_configured():
        logger.info("llm.complete_vision skipped: GEMINI_API_KEY not set")
        if raise_on_error:
            raise LlmError("GEMINI_API_KEY not configured")
        return empty
    if not image_bytes:
        if raise_on_error:
            raise LlmError("empty image")
        return empty

    try:
        import base64

        import httpx

        text = prompt if not system else f"{system}\n\n{prompt}"
        if json_schema:
            text += "\n\nRespond with JSON only."

        b64 = base64.b64encode(image_bytes).decode("ascii")
        mime = (mime_type or "image/jpeg").split(";")[0].strip() or "image/jpeg"
        api_key = os.getenv("GEMINI_API_KEY", "").strip()
        url = _gemini_url()
        body: dict[str, Any] = {
            "contents": [
                {
                    "parts": [
                        {"text": text},
                        {"inline_data": {"mime_type": mime, "data": b64}},
                    ]
                }
            ]
        }
        if json_schema:
            body["generationConfig"] = {"responseMimeType": "application/json"}
        with httpx.Client(timeout=httpx.Timeout(wait)) as client:
            resp = client.post(url, json=body, headers=_gemini_headers(api_key))
            resp.raise_for_status()
            result = _gemini_text(resp.json())
        if not result.strip():
            logger.warning("llm.complete_vision returned empty content")
            return empty
        return result
    except Exception as exc:
        logger.exception("llm.complete_vision failed (timeout=%ss)", wait)
        if raise_on_error:
            if _is_timeout(exc):
                raise LlmTimeoutError(
                    f"Gemini vision timed out after {wait}s"
                ) from exc
            raise LlmError(f"Gemini vision failed: {exc}") from exc
        return empty
