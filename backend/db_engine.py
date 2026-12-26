"""DuckDB in-memory SQL engine and dataset manager for MetricMind."""

from __future__ import annotations

import hashlib
import io
import re
import threading
import time
from pathlib import Path
from typing import Any

import duckdb
import numpy as np
import pandas as pd

from data_generator import SAMPLE_DATA_PATH, generate_sample_dataset
from dataset_library import (
    SAMPLE_DATASET_ID,
    ensure_sample_registered,
    get_dataset_entry,
    register_uploaded_dataset,
    set_active_dataset_id,
)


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
        self._lock = threading.RLock()
        self.conn = duckdb.connect(database=":memory:")
        self.table_name = "business_data"
        self.dataset_id = SAMPLE_DATASET_ID
        self.dataset_name = "sample_business_data.csv"
        self.dataset_hash = ""
        self.df: pd.DataFrame = pd.DataFrame()
        self._eda_cache: dict[str, dict[str, Any]] = {}
        self._anomaly_cache: dict[str, dict[tuple[str, float], dict[str, Any]]] = {}
        self._sql_cache: dict[str, dict[tuple[str, int], dict[str, Any]]] = {}
        self._nl_cache: dict[str, dict[tuple[str, str, str], dict[str, Any]]] = {}
        self.load_sample_data()

    def load_sample_data(self) -> pd.DataFrame:
        """Load or generate the 1,200-row sample dataset."""
        if not SAMPLE_DATA_PATH.exists():
            generate_sample_dataset(SAMPLE_DATA_PATH)
        df = pd.read_csv(SAMPLE_DATA_PATH)
        self.dataset_id = SAMPLE_DATASET_ID
        res = self.set_dataframe(df, dataset_name="sample_business_data.csv")
        ensure_sample_registered(self.df)
        set_active_dataset_id(SAMPLE_DATASET_ID)
        return res

    def activate_dataset(self, dataset_id: str) -> pd.DataFrame:
        """Switch active DuckDB table to a saved dataset without losing any work."""
        if dataset_id == SAMPLE_DATASET_ID:
            return self.load_sample_data()
        entry = get_dataset_entry(dataset_id)
        if not entry:
            raise ValueError(f"Dataset '{dataset_id}' not found.")
        file_path = Path(entry.get("file_path", ""))
        if not file_path.exists():
            raise ValueError(f"Stored dataset file missing for '{entry.get('name')}'.")
        df = pd.read_csv(file_path)
        self.dataset_id = dataset_id
        set_active_dataset_id(dataset_id)
        return self.set_dataframe(df, dataset_name=entry["name"])

    def load_uploaded_file(self, filename: str, content: bytes) -> pd.DataFrame:
        """Atomically parse an uploaded CSV or Excel file, validate it, and load into DuckDB."""
        lower = filename.lower()
        if lower.endswith(".csv"):
            df = self._read_csv_bulletproof(content)
        elif lower.endswith((".xlsx", ".xls")):
            df = self._read_excel_bulletproof(content)
        else:
            raise ValueError("Unsupported file format. Please upload a .csv, .xlsx, or .xls file.")

        df = df.dropna(how="all").dropna(axis=1, how="all")
        if df.empty or len(df.columns) == 0:
            raise ValueError("Uploaded file contains no usable rows or columns.")

        # Snapshot current state for atomic rollback on any validation failure
        prev_df = self.df.copy() if not self.df.empty else None
        prev_name = self.dataset_name
        prev_hash = self.dataset_hash

        with self._lock:
            try:
                staged = df.copy()
                staged.columns = sanitize_column_names(list(staged.columns))
                for col in staged.columns:
                    if staged[col].dtype == object and ("date" in col or "time" in col):
                        parsed = pd.to_datetime(staged[col], errors="coerce")
                        if parsed.notna().sum() >= len(staged) * 0.7:
                            staged[col] = parsed.dt.strftime("%Y-%m-%d")

                # Validate in an isolated ephemeral DuckDB connection before swapping
                staging_conn = duckdb.connect(database=":memory:")
                try:
                    staging_conn.register("business_data_staging", staged)
                    staging_conn.execute("SELECT COUNT(*) FROM business_data_staging").fetchall()
                finally:
                    staging_conn.close()

                entry = register_uploaded_dataset(staged, filename=Path(filename).name)
                self.dataset_id = entry["id"]
                return self.set_dataframe(staged, dataset_name=entry["name"])
            except Exception as exc:
                # Rollback to previous active dataset
                if prev_df is not None:
                    self.df = prev_df
                    self.dataset_name = prev_name
                    self.dataset_hash = prev_hash
                    self.conn.register(self.table_name, self.df)
                raise ValueError(f"Failed to validate '{Path(filename).name}': {exc}") from exc

    @staticmethod
    def _read_csv_bulletproof(content: bytes) -> pd.DataFrame:
        """Read CSV across common encodings and auto-detected delimiters."""
        encodings = ("utf-8", "utf-8-sig", "cp1252", "latin-1")
        last_err: Exception | None = None
        for enc in encodings:
            # First try auto-detected delimiter via python engine (handles ',', ';', '\t', '|')
            for kwargs in (
                {"encoding": enc},
                {"encoding": enc, "sep": None, "engine": "python"},
                {"encoding": enc, "sep": None, "engine": "python", "on_bad_lines": "skip"},
            ):
                try:
                    df = pd.read_csv(io.BytesIO(content), **kwargs)
                    if len(df.columns) == 1 and kwargs.get("sep") is None and "sep" not in kwargs:
                        # Might be semicolon/tab-delimited; let sep=None retry
                        raw_header = str(df.columns[0])
                        if any(d in raw_header for d in (";", "\t", "|")):
                            continue
                    if not df.empty or len(df.columns) > 0:
                        return df
                except Exception as exc:
                    last_err = exc
        raise ValueError(f"Unable to parse CSV file ({last_err}).")

    @staticmethod
    def _read_excel_bulletproof(content: bytes) -> pd.DataFrame:
        """Read the first non-empty sheet from an .xlsx / .xls workbook."""
        try:
            xls = pd.ExcelFile(io.BytesIO(content))
            for sheet in xls.sheet_names:
                df = xls.parse(sheet)
                df_clean = df.dropna(how="all").dropna(axis=1, how="all")
                if not df_clean.empty and len(df_clean.columns) > 0:
                    return df_clean
        except Exception as exc:
            raise ValueError(f"Unable to parse Excel workbook: {exc}") from exc
        raise ValueError("Excel workbook has no non-empty sheets.")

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

        # Compute deterministic dataset hash for in-memory caching
        row_hashes = pd.util.hash_pandas_object(self.df, index=False).to_numpy().tobytes()
        hasher = hashlib.sha256()
        hasher.update(dataset_name.encode("utf-8"))
        hasher.update(str(self.df.shape).encode("utf-8"))
        hasher.update(",".join(self.df.columns).encode("utf-8"))
        hasher.update(row_hashes)
        self.dataset_hash = hasher.hexdigest()[:16]

        self._precompute_caches()
        return self.df

    def _precompute_caches(self) -> None:
        """Pre-compute EDA and anomaly detection across all numeric metrics on load."""
        from anomaly_engine import detect_anomalies
        from eda_engine import run_automated_eda

        h = self.dataset_hash
        if h not in self._eda_cache:
            self._eda_cache[h] = run_automated_eda(self.df, self.dataset_name)

        anom_bucket = self._anomaly_cache.setdefault(h, {})
        numeric_cols = self._eda_cache[h].get("numeric_columns", [])
        for metric in numeric_cols:
            key = (str(metric), 2.5)
            if key not in anom_bucket:
                try:
                    anom_bucket[key] = detect_anomalies(self.df, metric=str(metric), z_threshold=2.5)
                except Exception:
                    pass

        self._sql_cache.setdefault(h, {})
        self._nl_cache.setdefault(h, {})

    def get_cached_eda(self) -> dict[str, Any]:
        """Return pre-computed EDA stats in <1ms."""
        if self.dataset_hash not in self._eda_cache:
            self._precompute_caches()
        return self._eda_cache[self.dataset_hash]

    def get_cached_anomalies(self, metric: str, z_threshold: float = 2.5) -> dict[str, Any]:
        """Return pre-computed anomaly detection results in <1ms."""
        from anomaly_engine import detect_anomalies

        bucket = self._anomaly_cache.setdefault(self.dataset_hash, {})
        key = (metric, round(float(z_threshold), 2))
        if key not in bucket:
            bucket[key] = detect_anomalies(self.df, metric=metric, z_threshold=z_threshold)
        return bucket[key]

    def execute_query(self, sql: str, limit: int = MAX_RESULT_ROWS) -> dict[str, Any]:
        """Validate and execute a read-only SQL query against DuckDB (with caching)."""
        safe_sql = validate_readonly_sql(sql)
        sql_bucket = self._sql_cache.setdefault(self.dataset_hash, {})
        cache_key = (safe_sql, limit)
        if cache_key in sql_bucket:
            cached = dict(sql_bucket[cache_key])
            cached["cached"] = True
            return cached

        start = time.perf_counter()
        with self._lock:
            result_df = self.conn.execute(safe_sql).fetchdf()
        elapsed_ms = round((time.perf_counter() - start) * 1000, 2)

        truncated = len(result_df) > limit
        if truncated:
            result_df = result_df.head(limit)

        # Convert to JSON-safe records (guarding against NaN, NaT, Inf)
        clean_df = result_df.replace([np.inf, -np.inf], np.nan)
        clean_df = clean_df.astype(object).where(pd.notna(clean_df), None)
        for col in result_df.columns:
            if pd.api.types.is_datetime64_any_dtype(result_df[col]):
                clean_df[col] = result_df[col].dt.strftime("%Y-%m-%d").where(result_df[col].notna(), None)

        rows = clean_df.to_dict(orient="records")
        result = {
            "sql": safe_sql,
            "columns": [str(c) for c in clean_df.columns],
            "rows": rows,
            "row_count": len(rows),
            "truncated": truncated,
            "execution_ms": elapsed_ms,
            "cached": False,
        }
        sql_bucket[cache_key] = result
        return result


db_engine = DuckDBEngine()
