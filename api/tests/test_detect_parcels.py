"""Onboarding satellite parcel detect (offline / no key)."""

from __future__ import annotations

import io

from fastapi.testclient import TestClient

from app.main import app
from app.services.parcel_detect import _normalize_parcels, detect_from_image

client = TestClient(app)

_MIN_JPEG = (
    b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00"
    b"\xff\xdb\x00C\x00\x08\x06\x06\x07\x06\x05\x08\x07\x07\x07\t\t"
    b"\x08\n\x0c\x14\r\x0c\x0b\x0b\x0c\x19\x12\x13\x0f\x14\x1d\x1a"
    b"\x1f\x1e\x1d\x1a\x1c\x1c $.\' \",#\x1c\x1c(7),01444\x1f\'9=82<.342"
    b"\xff\xc0\x00\x0b\x08\x00\x01\x00\x01\x01\x01\x11\x00"
    b"\xff\xc4\x00\x1f\x00\x00\x01\x05\x01\x01\x01\x01\x01\x01\x00\x00"
    b"\x00\x00\x00\x00\x00\x00\x01\x02\x03\x04\x05\x06\x07\x08\t\n\x0b"
    b"\xff\xda\x00\x08\x01\x01\x00\x00?\x00\x7f\xff\xd9"
)


def test_detect_parcels_fallback_without_gemini_key(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    res = client.post(
        "/onboarding/detect-parcels",
        files=[("file", ("farm.jpg", io.BytesIO(_MIN_JPEG), "image/jpeg"))],
    )
    assert res.status_code == 200
    body = res.json()
    assert body["source"] == "fallback"
    assert len(body["parcels"]) >= 1
    box = body["parcels"][0]["box"]
    assert 0 <= box["x"] <= 1
    assert 0 <= box["y"] <= 1
    assert box["width"] > 0
    assert box["height"] > 0
    assert "disclaimer_en" in body


def test_detect_parcels_rejects_empty_bytes(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    res = client.post(
        "/onboarding/detect-parcels",
        files=[("file", ("empty.jpg", io.BytesIO(b""), "image/jpeg"))],
    )
    assert res.status_code == 400


def test_normalize_parcels_clamps_and_skips_tiny():
    parcels = _normalize_parcels(
        {
            "parcels": [
                {"x": 0.1, "y": 0.2, "width": 0.3, "height": 0.4, "confidence": 0.9},
                {"x": -0.2, "y": 0.5, "width": 0.01, "height": 0.5},  # too narrow
                {"box": {"x": 0.8, "y": 0.8, "width": 0.5, "height": 0.5}},  # clamps
            ]
        }
    )
    assert len(parcels) == 2
    assert parcels[0].box.x == 0.1
    assert parcels[0].confidence == 0.9
    assert parcels[1].box.x == 0.8
    assert parcels[1].box.width <= 0.2 + 1e-9


def test_detect_from_image_service_fallback(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    out = detect_from_image(_MIN_JPEG, mime_type="image/jpeg")
    assert out.source == "fallback"
    # Somchai demo: jasmine rice + cassava (shared/mock/demo-farm-onboarding.json)
    assert len(out.parcels) == 2
