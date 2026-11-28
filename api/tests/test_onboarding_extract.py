"""Onboarding Gemini extract + history organise (offline / no key)."""

from __future__ import annotations

import io

from fastapi.testclient import TestClient

from app.main import app
from app.models import ExtractedRecordItem
from app.services.records_extract import organise_history

client = TestClient(app)


def test_extract_records_fallback_without_gemini_key(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    # Minimal 1x1 JPEG
    jpeg = (
        b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00"
        b"\xff\xdb\x00C\x00\x08\x06\x06\x07\x06\x05\x08\x07\x07\x07\t\t"
        b"\x08\n\x0c\x14\r\x0c\x0b\x0b\x0c\x19\x12\x13\x0f\x14\x1d\x1a"
        b"\x1f\x1e\x1d\x1a\x1c\x1c $.\' \",#\x1c\x1c(7),01444\x1f\'9=82<.342"
        b"\xff\xc0\x00\x0b\x08\x00\x01\x00\x01\x01\x01\x11\x00"
        b"\xff\xc4\x00\x1f\x00\x00\x01\x05\x01\x01\x01\x01\x01\x01\x00\x00"
        b"\x00\x00\x00\x00\x00\x00\x01\x02\x03\x04\x05\x06\x07\x08\t\n\x0b"
        b"\xff\xda\x00\x08\x01\x01\x00\x00?\x00\x7f\xff\xd9"
    )
    res = client.post(
        "/onboarding/extract-records",
        files=[("files", ("receipt.jpg", io.BytesIO(jpeg), "image/jpeg"))],
    )
    assert res.status_code == 200
    body = res.json()
    assert body["verified"] is False
    assert body["source"] == "fallback"
    # Offline path returns Somchai demo fixture (not empty OCR).
    assert len(body["records"]) >= 1
    assert body["history"]["sale_count"] >= 1
    assert "disclaimer_en" in body
    assert (
        "fact" in body["disclaimer_en"].lower()
        or "confirm" in body["disclaimer_en"].lower()
        or "demo" in body["disclaimer_en"].lower()
        or "unverified" in body["disclaimer_en"].lower()
    )


def test_extract_records_rejects_empty():
    res = client.post("/onboarding/extract-records", files=[])
    # Starlette/FastAPI may 422 on missing files
    assert res.status_code in (400, 422)


def test_organise_history_sums_confirmed_only_fields():
    records = [
        ExtractedRecordItem(
            id="1",
            kind="sale",
            amount_thb=15000,
            verified=True,
        ),
        ExtractedRecordItem(
            id="2",
            kind="expense",
            amount_thb=2000,
            verified=True,
        ),
        ExtractedRecordItem(
            id="3",
            kind="loan",
            debt_thb=50000,
            repayment_terms="12 months",
            verified=False,
        ),
        ExtractedRecordItem(
            id="4",
            kind="sale",
            quantity_kg=100,
            price_thb_per_kg=12.5,
            verified=True,
        ),
    ]
    history = organise_history(records)
    assert history.total_sales_thb == 15000 + 1250
    assert history.total_expenses_thb == 2000
    assert history.total_debt_thb == 50000
    assert history.sale_count == 2
    assert history.expense_count == 1
    assert history.loan_count == 1

    res = client.post(
        "/onboarding/organise-history",
        json={"records": [r.model_dump() for r in records]},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["history"]["total_sales_thb"] == 16250
    assert body["verified"] is False  # one unverified loan
