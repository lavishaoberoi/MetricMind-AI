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


def test_business_glossary_injection_and_multiturn_context():
    from glossary_store import DEFAULT_GLOSSARY_TERMS
    from llm_router import AIConfig, generate_sql_plan

    engine = DuckDBEngine()
    cfg = AIConfig(mode="cloud", provider="local_fallback")

    # 1. Glossary injection: "Net Revenue" -> SUM(revenue - refunds)
    plan_glossary = generate_sql_plan(
        df=engine.df,
        question="Show Net Revenue by region",
        config=cfg,
        glossary_terms=DEFAULT_GLOSSARY_TERMS,
    )
    assert "revenue - refunds" in plan_glossary["sql"].lower()
    res = engine.execute_query(plan_glossary["sql"])
    assert res["row_count"] == 4

    # 2. Multi-Turn follow-up filtering & monthly breakdown
    turn1 = generate_sql_plan(
        df=engine.df,
        question="Show revenue by product category",
        config=cfg,
    )
    turn2 = generate_sql_plan(
        df=engine.df,
        question="Now filter that to only Europe and break it down by month",
        config=cfg,
        conversation_history=[{"question": "Show revenue by product category", "sql": turn1["sql"]}],
    )
    assert "region = 'Europe'" in turn2["sql"]
    assert "STRFTIME" in turn2["sql"].upper()
    res_t2 = engine.execute_query(turn2["sql"])
    assert res_t2["row_count"] >= 1


def test_verified_query_cache_and_powerbi_export(tmp_path):
    from powerbi_service import (
        build_anomaly_tagged_dataframe,
        generate_dax_measures,
        generate_powerbi_push_script,
    )
    from verified_store import find_verified_match, save_verified_query

    engine = DuckDBEngine()
    v_path = tmp_path / "verified.json"
    save_verified_query(
        question="Show total revenue by region",
        schema_hash=engine.dataset_hash,
        sql_query="SELECT region, ROUND(SUM(revenue), 2) AS total_revenue FROM business_data GROUP BY region",
        chart_config={"type": "bar", "x_col": "region", "y_col": "total_revenue"},
        executive_summary={
            "observation": "North America leads.",
            "root_cause_hypothesis": "Higher enterprise volume.",
            "recommended_action": "Scale NA.",
        },
        path=v_path,
    )

    hit = find_verified_match(
        "Show total revenue by region?",
        schema_hash=engine.dataset_hash,
        path=v_path,
    )
    assert hit is not None
    assert "SUM(revenue)" in hit["sql_query"]

    # Power BI script, DAX measures, and anomaly-tagged CSV
    script = generate_powerbi_push_script(engine.df, engine.dataset_name)
    assert "https://api.powerbi.com/v1.0/myorg" in script
    assert '"is_anomaly"' in script

    dax = generate_dax_measures(
        [{"term": "Net Revenue", "formula": "Revenue - Refunds"}]
    )
    assert any("SUM(MetricMindData[revenue]) - SUM(MetricMindData[refunds])" in m["dax"] for m in dax)

    anomalies = engine.get_cached_anomalies("revenue", 2.5)
    tagged = build_anomaly_tagged_dataframe(engine.df, anomalies)
    assert {"is_anomaly", "anomaly_severity", "anomaly_trigger"}.issubset(set(tagged.columns))
    assert tagged["is_anomaly"].sum() > 0


def test_bulletproof_csv_excel_upload_and_atomic_rollback():
    import io
    from eda_engine import run_automated_eda

    engine = DuckDBEngine()
    assert engine.dataset_name == "sample_business_data.csv"

    # 1. Messy cp1252 semicolon-delimited CSV with duplicate headers, special chars, NaN, and no date column
    messy_csv = (
        "Client Name;Total Sales ($);Total Sales ($);Margin %\n"
        "Café Müller;1200.50;100;15.2\n"
        "Acme Corp;;200;\n"
        "Beta Ltd;950.00;150;22.4\n"
    ).encode("cp1252")
    df_csv = engine.load_uploaded_file("messy_sales.csv", messy_csv)
    assert len(df_csv) == 3
    eda_csv = engine.get_cached_eda()
    assert len(eda_csv["kpis"]) >= 2
    anom_no_date = engine.get_cached_anomalies("total_sales", 2.5)
    assert anom_no_date.get("no_date_column") is True

    # 2. Multi-sheet Excel (.xlsx) with empty first sheet and second sheet containing Inf
    buf = io.BytesIO()
    with pd.ExcelWriter(buf, engine="openpyxl") as writer:
        pd.DataFrame().to_excel(writer, sheet_name="EmptySheet", index=False)
        pd.DataFrame(
            {
                "Order Date": ["2026-01-01", "2026-01-02", "2026-01-03"],
                "Gross Revenue": [1000.0, float("inf"), 1500.0],
                "Region": ["West", "East", "West"],
            }
        ).to_excel(writer, sheet_name="DataSheet", index=False)
    df_xlsx = engine.load_uploaded_file("multi_sheet.xlsx", buf.getvalue())
    assert len(df_xlsx) == 3
    eda_xlsx = run_automated_eda(df_xlsx, "multi_sheet.xlsx")
    assert eda_xlsx["kpis"][0]["value"] == 2500.0

    # 3. Invalid upload triggers atomic rollback keeping multi_sheet.xlsx active
    with pytest.raises(ValueError):
        engine.load_uploaded_file("bad.txt", b"not a csv or excel")
    assert engine.dataset_name == "multi_sheet.xlsx"
    assert len(engine.df) == 3
