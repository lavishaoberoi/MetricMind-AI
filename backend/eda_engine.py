"""Automated Exploratory Data Analysis (EDA) & KPI Profiling for MetricMind."""

from __future__ import annotations

from typing import Any
import numpy as np
import pandas as pd
from pandas.api.types import is_numeric_dtype


def _find_date_column(df: pd.DataFrame) -> str | None:
    """Locate the primary date/time column in the DataFrame."""
    for col in df.columns:
        if "date" in str(col).lower():
            parsed = pd.to_datetime(df[col], errors="coerce")
            if parsed.notna().sum() >= len(df) * 0.5:
                return str(col)
    for col in df.columns:
        if df[col].dtype == object or pd.api.types.is_datetime64_any_dtype(df[col]):
            parsed = pd.to_datetime(df[col], errors="coerce")
            if parsed.notna().sum() >= len(df) * 0.8:
                return str(col)
    return None


def _compute_growth_and_sparkline(
    df: pd.DataFrame, metric_col: str, date_col: str | None, agg: str = "sum"
) -> tuple[float, list[float]]:
    """Compute period-over-period growth % and a 20-point sparkline."""
    if date_col and date_col in df.columns:
        temp = df[[date_col, metric_col]].copy()
        temp[date_col] = pd.to_datetime(temp[date_col], errors="coerce")
        temp = temp.dropna(subset=[date_col, metric_col]).sort_values(date_col)
        if not temp.empty:
            daily = (
                temp.groupby(date_col)[metric_col].sum()
                if agg == "sum"
                else temp.groupby(date_col)[metric_col].mean()
            )
            values = daily.to_numpy(dtype=float)
            if len(values) >= 4:
                mid = len(values) // 2
                prev_val = float(np.mean(values[:mid]))
                curr_val = float(np.mean(values[mid:]))
                growth = ((curr_val - prev_val) / abs(prev_val) * 100) if prev_val != 0 else 0.0
            else:
                growth = 0.0
            # Downsample to ~20 points for crisp sparklines
            if len(values) > 20:
                buckets = np.array_split(values, 20)
                sparkline = [round(float(np.mean(b)), 2) for b in buckets]
            else:
                sparkline = [round(float(v), 2) for v in values]
            return round(growth, 2), sparkline

    series = pd.to_numeric(df[metric_col], errors="coerce").dropna().to_numpy(dtype=float)
    if len(series) == 0:
        return 0.0, []
    buckets = np.array_split(series, min(20, len(series)))
    sparkline = [round(float(np.mean(b)), 2) for b in buckets]
    return 0.0, sparkline


def _infer_format(col_name: str) -> str:
    lower = col_name.lower()
    if any(
        k in lower
        for k in (
            "revenue",
            "refund",
            "cac",
            "cost",
            "price",
            "sales",
            "amount",
            "profit",
            "income",
            "spend",
            "budget",
            "arr",
            "mrr",
            "ltv",
        )
    ):
        return "currency"
    if any(k in lower for k in ("churn", "rate", "pct", "percent", "margin", "ratio", "conversion")):
        return "percent"
    return "number"


def _kpi_relevance_score(col_name: str, series: pd.Series) -> tuple[int, int]:
    """Rank numeric columns by business relevance for the top KPI strip."""
    lower = col_name.lower()
    if any(k in lower for k in ("_id", "id_", "index", "zip", "postal", "year", "month", "day")) or lower == "id":
        return (0, 0)
    fmt = _infer_format(col_name)
    if fmt == "currency":
        tier = 4
    elif fmt == "percent":
        tier = 3
    elif any(k in lower for k in ("order", "customer", "user", "qty", "quantity", "units", "sessions", "leads")):
        tier = 2
    else:
        tier = 1
    non_null = int(series.notna().sum())
    return (tier, non_null)


def run_automated_eda(df: pd.DataFrame, dataset_name: str) -> dict[str, Any]:
    """Compute summary stats, 4 executive KPI cards, top correlations, and column profiles."""
    row_count = int(len(df))
    col_count = int(len(df.columns))
    missing_total = int(df.isna().sum().sum())
    total_cells = row_count * col_count
    missing_pct = round((missing_total / total_cells) * 100, 2) if total_cells > 0 else 0.0

    date_col = _find_date_column(df)
    numeric_cols = [str(c) for c in df.columns if is_numeric_dtype(df[c])]

    # Dynamically pick top 4 most relevant numeric columns for any uploaded dataset
    kpis: list[dict[str, Any]] = []
    ranked_cols = sorted(
        numeric_cols,
        key=lambda nc: _kpi_relevance_score(nc, df[nc]),
        reverse=True,
    )
    selected_cols = ranked_cols[:4]

    for col in selected_cols:
        fmt = _infer_format(col)
        is_rate = fmt == "percent" or "cac" in col.lower()
        agg = "mean" if is_rate else "sum"
        series = pd.to_numeric(df[col], errors="coerce").dropna()
        val = float(series.mean()) if is_rate else float(series.sum())
        growth, sparkline = _compute_growth_and_sparkline(df, col, date_col, agg=agg)
        label = col.replace("_", " ").title()
        if is_rate and "avg" not in label.lower():
            label = f"Avg {label}"
        elif not is_rate and "total" not in label.lower():
            label = f"Total {label}"

        kpis.append(
            {
                "id": col,
                "label": label,
                "value": round(val, 2),
                "format": fmt,
                "growth_pct": growth,
                "sparkline": sparkline,
                "aggregation": agg,
            }
        )

    # Top Pearson Correlations
    correlations: list[dict[str, Any]] = []
    if len(numeric_cols) >= 2:
        corr_matrix = df[numeric_cols].corr(numeric_only=True)
        pairs: list[tuple[str, str, float]] = []
        for i in range(len(numeric_cols)):
            for j in range(i + 1, len(numeric_cols)):
                c1, c2 = numeric_cols[i], numeric_cols[j]
                val = corr_matrix.loc[c1, c2]
                if pd.notna(val):
                    pairs.append((c1, c2, float(val)))
        pairs.sort(key=lambda x: abs(x[2]), reverse=True)
        for c1, c2, val in pairs[:6]:
            correlations.append(
                {
                    "col_a": c1,
                    "col_b": c2,
                    "correlation": round(val, 3),
                    "strength": "Strong" if abs(val) >= 0.6 else "Moderate" if abs(val) >= 0.3 else "Weak",
                }
            )

    # Column Profiling for Data Schema & Profiling Drawer
    profiles: list[dict[str, Any]] = []
    for col in df.columns:
        s = df[col]
        nulls = int(s.isna().sum())
        unique = int(s.nunique(dropna=True))
        profile: dict[str, Any] = {
            "name": str(col),
            "dtype": str(s.dtype),
            "missing": nulls,
            "missing_pct": round((nulls / row_count) * 100, 2) if row_count > 0 else 0.0,
            "unique": unique,
        }
        if is_numeric_dtype(s):
            clean = pd.to_numeric(s, errors="coerce").dropna()
            profile["kind"] = "numeric"
            profile["min"] = round(float(clean.min()), 2) if len(clean) else None
            profile["max"] = round(float(clean.max()), 2) if len(clean) else None
            profile["mean"] = round(float(clean.mean()), 2) if len(clean) else None
            profile["std"] = round(float(clean.std(ddof=0)), 2) if len(clean) else None
        else:
            profile["kind"] = "datetime" if str(col) == date_col else "categorical"
            if str(col) == date_col:
                parsed = pd.to_datetime(s, errors="coerce").dropna()
                profile["min"] = parsed.min().strftime("%Y-%m-%d") if len(parsed) else None
                profile["max"] = parsed.max().strftime("%Y-%m-%d") if len(parsed) else None
        profiles.append(profile)

    return {
        "dataset_name": dataset_name,
        "row_count": row_count,
        "column_count": col_count,
        "missing_values": missing_total,
        "missing_pct": missing_pct,
        "date_column": date_col,
        "numeric_columns": numeric_cols,
        "kpis": kpis,
        "top_correlations": correlations,
        "profiles": profiles,
    }
