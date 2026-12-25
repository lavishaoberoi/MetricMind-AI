"""Unit tests for MetricMind privacy_guard, DuckDB querying, and anomaly detection."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pandas as pd
import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from anomaly_engine import detect_anomalies, investigate_anomaly_root_cause
from db_engine import DuckDBEngine, validate_readonly_sql
from privacy_guard import PrivacyGuard


def test_privacy_guard_zero_row_exposure_and_pii_redaction():
    guard = PrivacyGuard()
    df = pd.DataFrame(
        {
            "date": ["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04"],
            "region": ["North America", "Europe", "APAC", "LATAM"],
            "customer_email": [
                "alice.secret@example.com",
                "bob.private@example.com",
                "carol@example.com",
                "dave@example.com",
            ],
            "revenue": [1500.50, 1842.33, 2110.11, 2300.75],
        }
    )

    payload = guard.prepare_llm_payload(
        df=df,
        user_question="Check revenue for alice.secret@example.com and SSN 123-45-6789",
        provider="gemini",
        mode="cloud",
    )

    serialized = json.dumps(payload)
    # Zero raw row values or PII may appear in payload
    assert "alice.secret@example.com" not in serialized
    assert "bob.private@example.com" not in serialized
    assert "123-45-6789" not in serialized
    assert "North America" not in serialized
    assert "1842.33" not in serialized
    assert "2110.11" not in serialized
    assert "rows" not in payload["schema"]

    assert "[REDACTED_EMAIL]" in payload["question"]
    assert "[REDACTED_SSN]" in payload["question"]
    assert payload["schema"]["zero_row_exposure"] is True

    email_col = next(c for c in payload["schema"]["columns"] if c["name"] == "customer_email")
    assert email_col["pii_masked"] is True
    assert email_col["semantic_type"] == "pii_restricted"


def test_duckdb_sample_load_and_readonly_sql_validation():
    engine = DuckDBEngine()
    assert len(engine.df) == 1200

    res = engine.execute_query(
        "SELECT region, ROUND(SUM(revenue), 2) AS total_rev FROM business_data GROUP BY region"
    )
    assert res["row_count"] == 4
    assert set(res["columns"]) == {"region", "total_rev"}

    with pytest.raises(ValueError):
        validate_readonly_sql("DROP TABLE business_data")

    with pytest.raises(ValueError):
        validate_readonly_sql("DELETE FROM business_data WHERE revenue > 0")

    with pytest.raises(ValueError):
        validate_readonly_sql("SELECT * FROM business_data; SELECT 1")

    with pytest.raises(ValueError):
        validate_readonly_sql("COPY business_data TO 'out.csv'")


def test_anomaly_detection_and_root_cause():
    engine = DuckDBEngine()

    rev_anomalies = detect_anomalies(engine.df, metric="revenue", z_threshold=2.5)
    assert rev_anomalies["summary"]["anomaly_count"] >= 2
    assert any(abs(a["z_score"]) >= 2.5 for a in rev_anomalies["anomalies"])

    refund_anomalies = detect_anomalies(engine.df, metric="refunds", z_threshold=2.5)
    assert refund_anomalies["summary"]["anomaly_count"] >= 1

    top_event = rev_anomalies["anomalies"][0]
    rca = investigate_anomaly_root_cause(engine.df, metric="revenue", date_value=top_event["date"])
    assert rca["observation"]
    assert rca["root_cause_hypothesis"]
    assert rca["recommended_action"]
    assert len(rca["breakdown"]) > 0
