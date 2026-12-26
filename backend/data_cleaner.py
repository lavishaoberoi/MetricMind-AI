"""Universal Data Ingestion & Cleaning Engine for MetricMind.

Generalizes preprocessing for any unseen CSV/Excel dataset:
1. Drops completely blank rows and sparse metadata/footer rows (>= 75% missing).
2. Normalizes column headers into safe, deduplicated snake_case SQL identifiers.
3. Coerces currency/percentage/comma-formatted string columns to numeric (>= 85% threshold).
4. Detects and normalizes datetime columns (>= 85% threshold).
"""

from __future__ import annotations

import re
from typing import Any

import numpy as np
import pandas as pd
from pandas.api.types import is_datetime64_any_dtype, is_numeric_dtype, is_string_dtype


NULL_PLACEHOLDERS = {
    "",
    "n/a",
    "na",
    "null",
    "none",
    "nan",
    "nat",
    "-",
    "--",
    "nil",
    "missing",
    "#n/a",
    "#value!",
}

DATE_COL_HINTS = re.compile(
    r"(date|time|timestamp|created|updated|month|day|year|period)", re.IGNORECASE
)

DATE_VALUE_PATTERN = re.compile(
    r"^\s*(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4})(?:[T\s]\d{1,2}:\d{2}(?::\d{2})?)?\s*$"
)


def sanitize_column_names(columns: list[Any]) -> list[str]:
    """Normalize column names into safe, unique snake_case SQL identifiers."""
    seen: dict[str, int] = {}
    cleaned: list[str] = []
    for idx, col in enumerate(columns):
        base = re.sub(r"[^a-zA-Z0-9_]+", "_", str(col).strip().lower()).strip("_")
        if not base or base[0].isdigit():
            base = f"col_{base or idx}"
        if base in seen:
            seen[base] += 1
            name = f"{base}_{seen[base]}"
        else:
            seen[base] = 0
            name = base
        cleaned.append(name)
    return cleaned


def _normalize_null_placeholders(series: pd.Series) -> pd.Series:
    """Replace common string null placeholders with np.nan."""
    if is_numeric_dtype(series) or is_datetime64_any_dtype(series):
        return series
    s_str = series.astype(str).str.strip()
    is_null_mask = series.isna() | s_str.str.lower().isin(NULL_PLACEHOLDERS)
    return series.where(~is_null_mask, np.nan)


def _try_coerce_numeric(series: pd.Series) -> pd.Series | None:
    """Coerce string column with currency/percentage/commas to numeric if >= 85% valid."""
    if is_numeric_dtype(series) or is_datetime64_any_dtype(series):
        return None
    if not (series.dtype == object or is_string_dtype(series)):
        return None

    non_null = series.dropna()
    if len(non_null) == 0:
        return None

    cleaned_str = (
        non_null.astype(str)
        .str.strip()
        .str.replace(r"[\$€₹£,\s]", "", regex=True)
        .str.replace(r"%$", "", regex=True)
    )
    # Handle accounting negatives like (123.45) -> -123.45
    cleaned_str = cleaned_str.str.replace(r"^\((.+)\)$", r"-\1", regex=True)

    parsed = pd.to_numeric(cleaned_str, errors="coerce")
    valid_ratio = float(parsed.notna().sum()) / len(non_null)
    if valid_ratio < 0.85:
        return None

    # Apply to full series preserving original NaNs
    full_str = (
        series.astype(str)
        .str.strip()
        .str.replace(r"[\$€₹£,\s]", "", regex=True)
        .str.replace(r"%$", "", regex=True)
        .str.replace(r"^\((.+)\)$", r"-\1", regex=True)
    )
    full_parsed = pd.to_numeric(full_str, errors="coerce").where(series.notna(), np.nan)
    return full_parsed


def _try_coerce_datetime(series: pd.Series, col_name: str) -> pd.Series | None:
    """Detect and normalize datetime columns to YYYY-MM-DD if >= 85% parse cleanly."""
    if is_numeric_dtype(series) or is_datetime64_any_dtype(series):
        return None

    non_null = series.dropna()
    if len(non_null) == 0:
        return None

    has_name_hint = bool(DATE_COL_HINTS.search(col_name))
    sample_vals = non_null.astype(str).head(25)
    matches_pattern = sum(bool(DATE_VALUE_PATTERN.match(v)) for v in sample_vals) >= len(sample_vals) * 0.7

    if not (has_name_hint or matches_pattern):
        return None

    parsed = pd.to_datetime(non_null, errors="coerce", format="mixed")
    valid_ratio = float(parsed.notna().sum()) / len(non_null)
    if valid_ratio < 0.85:
        return None

    full_parsed = pd.to_datetime(series, errors="coerce", format="mixed")
    return full_parsed.dt.strftime("%Y-%m-%d").where(full_parsed.notna(), np.nan)


def clean_dataframe(raw_df: pd.DataFrame) -> tuple[pd.DataFrame, dict[str, Any]]:
    """Run universal ingestion cleaning on any DataFrame.

    Returns (cleaned_df, cleaning_report).
    """
    df = raw_df.copy()
    initial_rows = int(len(df))

    # 1. Drop completely empty columns and completely blank rows
    df = df.dropna(axis=1, how="all").dropna(axis=0, how="all")

    # 2. Sanitize column names
    df.columns = sanitize_column_names(list(df.columns))

    # 3. Normalize common null placeholders across all columns before sparsity check
    for col in df.columns:
        df[col] = _normalize_null_placeholders(df[col])

    # 4. Drop sparse garbage/footer/header rows where >= 75% of columns are missing
    n_cols = len(df.columns)
    if n_cols >= 2 and len(df) > 0:
        missing_fraction = df.isna().sum(axis=1) / n_cols
        df = df.loc[missing_fraction < 0.75].copy()

    cleaned_rows_dropped = max(0, initial_rows - int(len(df)))
    df = df.reset_index(drop=True)

    coerced_numeric_cols: list[str] = []
    coerced_date_cols: list[str] = []

    # 5. Smart numeric coercion & automatic datetime detection
    for col in df.columns:
        num_series = _try_coerce_numeric(df[col])
        if num_series is not None:
            df[col] = num_series
            coerced_numeric_cols.append(col)
            continue

        dt_series = _try_coerce_datetime(df[col], col)
        if dt_series is not None:
            df[col] = dt_series
            coerced_date_cols.append(col)

    report = {
        "initial_rows": initial_rows,
        "final_rows": int(len(df)),
        "cleaned_rows_dropped": cleaned_rows_dropped,
        "coerced_numeric_cols": coerced_numeric_cols,
        "coerced_date_cols": coerced_date_cols,
    }
    return df, report
