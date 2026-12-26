"""Automated generalization tests for universal CSV/Excel ingestion & EDA."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pandas as pd

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from data_cleaner import clean_dataframe
from db_engine import DuckDBEngine
from eda_engine import run_automated_eda


def test_messy_financial_csv_currency_percentage_coercion():
    """1. Messy financial CSV with $, commas, % signs, and 'N/A' strings."""
    raw = pd.DataFrame(
        {
            "Account Name": ["Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta", "Eta"],
            "Gross Revenue ($)": ["$1,250.50", "$3,400.00", "N/A", "$980.25", "$2,100", "$1,500", "$4,000"],
            "Net Margin %": ["18.5%", "22.0%", "15.2%", "-", "19.8%", "21.0%", "24.5%"],
        }
    )
    cleaned, report = clean_dataframe(raw)
    assert "gross_revenue" in cleaned.columns
    assert "net_margin" in cleaned.columns
    assert pd.api.types.is_numeric_dtype(cleaned["gross_revenue"])
    assert pd.api.types.is_numeric_dtype(cleaned["net_margin"])
    assert cleaned["gross_revenue"].isna().sum() == 1
    assert cleaned["net_margin"].isna().sum() == 1
    assert "gross_revenue" in report["coerced_numeric_cols"]

    eda = run_automated_eda(cleaned, "messy_financial.csv")
    assert len(eda["sample_rows"]) == 7
    # Ensure strict JSON compliance (no NaN/Inf)
    json.dumps(eda, allow_nan=False)


def test_scientific_csv_with_trailing_footer_row():
    """2. Scientific/Kaggle-style CSV with a trailing text credit/footer row."""
    raw = pd.DataFrame(
        {
            "Sample ID": ["S1", "S2", "S3", "S4", "Source: Kaggle Open Science Dataset 2026"],
            "Temperature C": ["22.4", "23.1", "21.8", "24.0", None],
            "Purity %": ["99.1%", "98.7%", "99.4%", "99.0%", None],
            "Lab Site": ["Zurich", "Boston", "Tokyo", "Zurich", None],
        }
    )
    cleaned, report = clean_dataframe(raw)
    assert report["cleaned_rows_dropped"] == 1
    assert len(cleaned) == 4
    assert pd.api.types.is_numeric_dtype(cleaned["temperature_c"])
    assert pd.api.types.is_numeric_dtype(cleaned["purity"])

    eda = run_automated_eda(cleaned, "lab_samples.csv", cleaned_rows_dropped=report["cleaned_rows_dropped"])
    assert eda["cleaned_rows_dropped"] == 1
    assert eda["data_health"]["cleaned_rows_dropped"] == 1
    assert len(eda["sample_rows"]) == 4


def test_european_semicolon_latin1_multiformat_dates():
    """3. Multi-format date & European semicolon-delimited CSV with Latin-1 encoding."""
    csv_bytes = (
        "Order Date;Client;Amount (€);Region\n"
        "2026-01-15;Café Zürich;€1200.50;EMEA\n"
        "16/02/2026;Müller GmbH;€2450.00;EMEA\n"
        "2026-03-20;Société Générale;€980.25;EMEA\n"
        "2026-04-05;Nordic AB;€1750.00;Nordics\n"
        "2026-05-11;Iberia SL;€1100.00;EMEA\n"
        "2026-06-18;Alpine AG;€2900.00;DACH\n"
        "2026-07-22;Delta SA;€1600.00;EMEA\n"
    ).encode("cp1252")

    df = DuckDBEngine._read_csv_bulletproof(csv_bytes)
    cleaned, report = clean_dataframe(df)
    assert len(cleaned) == 7
    assert "order_date" in report["coerced_date_cols"]
    assert pd.api.types.is_numeric_dtype(cleaned["amount"])
    assert cleaned["order_date"].iloc[1] == "2026-02-16"


def test_tiny_edge_case_csv_small_sample_warning():
    """4. Tiny edge-case CSV (< 10 rows) with missing values & Inf guard."""
    raw = pd.DataFrame(
        {
            "metric_a": [10.0, 20.0, None, 40.0, float("inf")],
            "metric_b": [100.0, 200.0, 300.0, None, 500.0],
            "group": ["A", "B", "A", None, "B"],
        }
    )
    cleaned, _ = clean_dataframe(raw)
    eda = run_automated_eda(cleaned, "tiny.csv")
    assert eda["row_count"] == 5
    assert eda["data_health"]["small_sample_warning"] is True
    assert len(eda["sample_rows"]) == 5
    assert len(eda["data_health"]["columns_with_missing"]) >= 2
    json.dumps(eda, allow_nan=False)
