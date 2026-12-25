"""DuckDB in-memory SQL engine and dataset manager for MetricMind."""

from __future__ import annotations

import io
import re
import time
from pathlib import Path
from typing import Any

import duckdb
import numpy as np
import pandas as pd

from data_generator import SAMPLE_DATA_PATH, generate_sample_dataset


FORBIDDEN_SQL_KEYWORDS = re.compile(
    r"\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|REPLACE|TRUNCATE|ATTACH|DETACH|"
    r"COPY|EXPORT|IMPORT|PRAGMA|CALL|LOAD|INSTALL|EXEC|EXECUTE|MERGE|VACUUM|"
    r"READ_CSV|READ_PARQUET|READ_JSON|GLOB)\b",
    re.IGNORECASE,
)

MAX_RESULT_ROWS = 2000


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


def validate_readonly_sql(sql: str) -> str:
    """Validate that SQL is a single read-only SELECT or WITH query."""
    if not sql or not sql.strip():
        raise ValueError("SQL query is empty.")

    cleaned = sql.strip()
    # Strip markdown SQL code fences if present
    cleaned = re.sub(r"^```(?:sql)?\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned).strip()

    # Strip trailing semicolon only; reject embedded semicolons
    if cleaned.endswith(";"):
        cleaned = cleaned[:-1].strip()
    if ";" in cleaned:
        raise ValueError("Multiple SQL statements are not allowed.")

    upper = cleaned.lstrip().upper()
    if not (upper.startswith("SELECT") or upper.startswith("WITH")):
        raise ValueError("Only read-only SELECT or WITH queries are permitted.")

    match = FORBIDDEN_SQL_KEYWORDS.search(cleaned)
    if match:
        raise ValueError(f"Forbidden SQL keyword detected: {match.group(1).upper()}")

    return cleaned


class DuckDBEngine:
    """Manages the active dataset and read-only DuckDB execution."""

    def __init__(self) -> None:
        self.conn = duckdb.connect(database=":memory:")
        self.table_name = "business_data"
        self.dataset_name = "sample_business_data.csv"
        self.df: pd.DataFrame = pd.DataFrame()
        self.load_sample_data()

    def load_sample_data(self) -> pd.DataFrame:
        """Load or generate the 1,200-row sample dataset."""
        if not SAMPLE_DATA_PATH.exists():
            generate_sample_dataset(SAMPLE_DATA_PATH)
        df = pd.read_csv(SAMPLE_DATA_PATH)
        return self.set_dataframe(df, dataset_name="sample_business_data.csv")

    def load_uploaded_file(self, filename: str, content: bytes) -> pd.DataFrame:
        """Parse an uploaded CSV or Excel file and load it into DuckDB."""
        lower = filename.lower()
        if lower.endswith(".csv"):
            df = pd.read_csv(io.BytesIO(content))
        elif lower.endswith((".xlsx", ".xls")):
            df = pd.read_excel(io.BytesIO(content))
        else:
            raise ValueError("Unsupported file format. Please upload a .csv, .xlsx, or .xls file.")

        if df.empty or len(df.columns) == 0:
            raise ValueError("Uploaded file contains no rows or columns.")

        return self.set_dataframe(df, dataset_name=Path(filename).name)

    def set_dataframe(self, df: pd.DataFrame, dataset_name: str) -> pd.DataFrame:
        """Normalize columns, parse date columns, and register in DuckDB."""
        df = df.copy()
        df.columns = sanitize_column_names(list(df.columns))

        # Auto-parse likely date columns
        for col in df.columns:
            if df[col].dtype == object and ("date" in col or "time" in col):
                parsed = pd.to_datetime(df[col], errors="coerce")
                if parsed.notna().sum() >= len(df) * 0.7:
                    df[col] = parsed.dt.strftime("%Y-%m-%d")

        self.df = df
        self.dataset_name = dataset_name
        self.conn.register(self.table_name, self.df)
        return self.df

    def execute_query(self, sql: str, limit: int = MAX_RESULT_ROWS) -> dict[str, Any]:
        """Validate and execute a read-only SQL query against DuckDB."""
        safe_sql = validate_readonly_sql(sql)
        start = time.perf_counter()
        rel = self.conn.execute(safe_sql)
        result_df = rel.fetchdf()
        elapsed_ms = round((time.perf_counter() - start) * 1000, 2)

        truncated = len(result_df) > limit
        if truncated:
            result_df = result_df.head(limit)

        # Convert to JSON-safe records
        clean_df = result_df.replace({np.nan: None})
        for col in clean_df.columns:
            if pd.api.types.is_datetime64_any_dtype(clean_df[col]):
                clean_df[col] = clean_df[col].dt.strftime("%Y-%m-%d")

        rows = clean_df.to_dict(orient="records")
        return {
            "sql": safe_sql,
            "columns": [str(c) for c in clean_df.columns],
            "rows": rows,
            "row_count": len(rows),
            "truncated": truncated,
            "execution_ms": elapsed_ms,
        }


db_engine = DuckDBEngine()
