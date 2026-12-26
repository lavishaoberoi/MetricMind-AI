"""Anomaly Detection Engine using IsolationForest + Z-score (> 2.5 sigma)."""

from __future__ import annotations

from typing import Any
import numpy as np
import pandas as pd

try:
    from sklearn.ensemble import IsolationForest  # type: ignore
except (ImportError, OSError):
    class IsolationForest:  # type: ignore
        """Pure-NumPy IsolationForest fallback when native sklearn DLLs are blocked."""

        def __init__(
            self,
            contamination: float = 0.04,
            n_estimators: int = 100,
            random_state: int = 42,
            n_jobs: int = -1,
        ) -> None:
            self.contamination = contamination
            self.n_estimators = n_estimators
            self.random_state = random_state
            self.n_jobs = n_jobs

        @staticmethod
        def _c_factor(n: int) -> float:
            if n <= 1:
                return 0.0
            if n == 2:
                return 1.0
            return 2.0 * (np.log(n - 1) + 0.5772156649) - 2.0 * (n - 1) / n

        def _path_length(
            self, x: np.ndarray, X_sub: np.ndarray, rng: np.random.Generator, max_depth: int, depth: int = 0
        ) -> float:
            n = len(X_sub)
            if depth >= max_depth or n <= 1:
                return depth + self._c_factor(n)
            feat = int(rng.integers(0, X_sub.shape[1]))
            col = X_sub[:, feat]
            c_min, c_max = float(col.min()), float(col.max())
            if c_min == c_max:
                return depth + self._c_factor(n)
            split = float(rng.uniform(c_min, c_max))
            mask = col < split if x[feat] < split else col >= split
            return self._path_length(x, X_sub[mask], rng, max_depth, depth + 1)

        def fit_predict(self, X: np.ndarray) -> np.ndarray:
            rng = np.random.default_rng(self.random_state)
            n_samples = len(X)
            sub_size = min(256, n_samples)
            max_depth = int(np.ceil(np.log2(max(sub_size, 2))))
            c_n = self._c_factor(sub_size) or 1.0

            avg_depths = np.zeros(n_samples, dtype=float)
            for _ in range(self.n_estimators):
                idx = rng.choice(n_samples, size=sub_size, replace=False)
                X_sub = X[idx]
                for i in range(n_samples):
                    avg_depths[i] += self._path_length(X[i], X_sub, rng, max_depth)
            avg_depths /= self.n_estimators
            scores = np.power(2.0, -avg_depths / c_n)
            threshold = float(np.quantile(scores, 1.0 - self.contamination))
            return np.where(scores >= threshold, -1, 1)

from eda_engine import _find_date_column


def detect_anomalies(
    df: pd.DataFrame,
    metric: str = "revenue",
    z_threshold: float = 2.5,
    contamination: float = 0.04,
) -> dict[str, Any]:
    """Run IsolationForest and rolling/global Z-score anomaly detection on a metric."""
    if metric not in df.columns:
        numeric_cols = [c for c in df.columns if pd.api.types.is_numeric_dtype(df[c])]
        if not numeric_cols:
            return {
                "metric": metric,
                "date_column": None,
                "no_date_column": True,
                "message": "No numeric columns available for anomaly detection in this dataset.",
                "z_threshold": z_threshold,
                "series": [],
                "anomalies": [],
                "summary": {"total_points": 0, "anomaly_count": 0},
            }
        metric = str(numeric_cols[0])

    date_col = _find_date_column(df)
    if not date_col:
        return {
            "metric": metric,
            "date_column": None,
            "no_date_column": True,
            "message": "No date/time column detected in this dataset — time-series anomaly scanning was skipped.",
            "z_threshold": z_threshold,
            "series": [],
            "anomalies": [],
            "summary": {"total_points": 0, "anomaly_count": 0},
        }

    is_rate = any(k in metric.lower() for k in ("churn", "rate", "cac"))

    temp = df[[date_col, metric]].copy()
    temp[date_col] = pd.to_datetime(temp[date_col], errors="coerce")
    temp[metric] = pd.to_numeric(temp[metric], errors="coerce").replace([np.inf, -np.inf], np.nan)
    temp = temp.dropna(subset=[date_col, metric])
    agg_series = (
        temp.groupby(date_col)[metric].mean()
        if is_rate
        else temp.groupby(date_col)[metric].sum()
    ).sort_index()
    dates = [d.strftime("%Y-%m-%d") for d in agg_series.index]
    values = agg_series.to_numpy(dtype=float)

    if len(values) < 5:
        return {
            "metric": metric,
            "date_column": date_col,
            "no_date_column": False,
            "z_threshold": z_threshold,
            "series": [],
            "anomalies": [],
            "summary": {"total_points": len(values), "anomaly_count": 0},
        }

    s = pd.Series(values)
    rolling_mean = s.rolling(window=min(14, max(3, len(s) // 10)), min_periods=1, center=True).mean()
    rolling_std = s.rolling(window=min(14, max(3, len(s) // 10)), min_periods=1, center=True).std(ddof=0)

    global_mean = float(np.mean(values))
    global_std = float(np.std(values)) if float(np.std(values)) > 0 else 1e-6

    # Combine global and local deviation for robust Z-score
    effective_std = np.where(rolling_std.to_numpy() > global_std * 0.35, rolling_std.to_numpy(), global_std)
    z_scores = (values - rolling_mean.to_numpy()) / np.where(effective_std > 0, effective_std, global_std)

    # IsolationForest on [value, z_score, delta_from_rolling]
    features = np.column_stack([values, z_scores, values - rolling_mean.to_numpy()])
    iso = IsolationForest(
        contamination=min(max(contamination, 0.01), 0.2),
        random_state=42,
        n_jobs=-1,
    )
    iso_preds = iso.fit_predict(features)  # -1 = anomaly, 1 = normal

    series_out: list[dict[str, Any]] = []
    anomalies_out: list[dict[str, Any]] = []

    for idx, (dt, val, r_mean, z, iso_flag) in enumerate(
        zip(dates, values, rolling_mean.to_numpy(), z_scores, iso_preds)
    ):
        is_z = abs(float(z)) >= z_threshold
        is_iso = int(iso_flag) == -1
        is_anom = bool(is_z or (is_iso and abs(float(z)) >= 1.8))

        if is_z and is_iso:
            method = "Z-Score + IsolationForest"
        elif is_z:
            method = f"Z-Score (>{z_threshold}σ)"
        elif is_anom:
            method = "IsolationForest"
        else:
            method = "Normal"

        direction = "spike" if val >= r_mean else "drop"
        severity = "critical" if abs(float(z)) >= 3.5 else "high" if abs(float(z)) >= 2.5 else "moderate"
        deviation_pct = round(((val - r_mean) / abs(r_mean) * 100) if r_mean != 0 else 0.0, 2)

        point = {
            "date": dt,
            "value": round(float(val), 2),
            "expected": round(float(r_mean), 2),
            "z_score": round(float(z), 2),
            "is_anomaly": is_anom,
            "is_zscore": is_z,
            "is_iforest": is_iso,
            "direction": direction,
        }
        series_out.append(point)

        if is_anom:
            anomalies_out.append(
                {
                    "id": f"{metric}-{dt}-{idx}",
                    "date": dt,
                    "metric": metric,
                    "value": round(float(val), 2),
                    "expected_value": round(float(r_mean), 2),
                    "z_score": round(float(z), 2),
                    "deviation_pct": deviation_pct,
                    "direction": direction,
                    "severity": severity,
                    "detection_method": method,
                }
            )

    anomalies_out.sort(key=lambda x: abs(x["z_score"]), reverse=True)

    return {
        "metric": metric,
        "date_column": date_col,
        "no_date_column": False,
        "z_threshold": z_threshold,
        "series": series_out,
        "anomalies": anomalies_out,
        "summary": {
            "total_points": len(series_out),
            "anomaly_count": len(anomalies_out),
            "global_mean": round(global_mean, 2),
            "global_std": round(global_std, 2),
        },
    }


def investigate_anomaly_root_cause(
    df: pd.DataFrame, metric: str, date_value: str
) -> dict[str, Any]:
    """Analyze dimensional breakdowns for an anomalous date to build an executive insight."""
    date_col = _find_date_column(df)
    if not date_col or metric not in df.columns:
        return {
            "observation": f"Anomaly detected in {metric} on {date_value}.",
            "root_cause_hypothesis": "Insufficient dimensional or date metadata to isolate segment drivers.",
            "recommended_action": "Review upstream operational logs and segment-level exports for this period.",
            "breakdown": [],
        }

    day_df = df[df[date_col].astype(str) == str(date_value)]
    baseline_df = df[df[date_col].astype(str) != str(date_value)]

    if day_df.empty:
        return {
            "observation": f"No records matched {date_col} = {date_value}.",
            "root_cause_hypothesis": "Date formatting mismatch or filtered dataset.",
            "recommended_action": "Reload the dataset and re-run anomaly detection.",
            "breakdown": [],
        }

    is_rate = any(k in metric.lower() for k in ("churn", "rate", "cac"))
    day_val = float(day_df[metric].mean() if is_rate else day_df[metric].sum())
    base_daily = (
        baseline_df.groupby(date_col)[metric].mean()
        if is_rate
        else baseline_df.groupby(date_col)[metric].sum()
    )
    base_val = float(base_daily.mean()) if not base_daily.empty else day_val
    pct_diff = round(((day_val - base_val) / abs(base_val) * 100) if base_val != 0 else 0.0, 1)
    direction = "surged" if pct_diff >= 0 else "dropped"

    # Find top contributing categorical dimension
    cat_cols = [
        str(c)
        for c in df.columns
        if c != date_col and not pd.api.types.is_numeric_dtype(df[c]) and df[c].nunique() <= 30
    ]

    top_driver: dict[str, Any] | None = None
    breakdowns: list[dict[str, Any]] = []

    for cat in cat_cols[:3]:
        day_grp = (
            day_df.groupby(cat)[metric].mean() if is_rate else day_df.groupby(cat)[metric].sum()
        )
        base_grp = (
            baseline_df.groupby([date_col, cat])[metric].mean().groupby(cat).mean()
            if is_rate
            else baseline_df.groupby([date_col, cat])[metric].sum().groupby(cat).mean()
        )
        for seg, val in day_grp.items():
            b_val = float(base_grp.get(seg, val))
            seg_diff = ((float(val) - b_val) / abs(b_val) * 100) if b_val != 0 else 0.0
            entry = {
                "dimension": cat,
                "segment": str(seg),
                "day_value": round(float(val), 2),
                "baseline_value": round(b_val, 2),
                "change_pct": round(seg_diff, 1),
            }
            breakdowns.append(entry)
            if top_driver is None or abs(seg_diff) > abs(top_driver["change_pct"]):
                top_driver = entry

    breakdowns.sort(key=lambda x: abs(x["change_pct"]), reverse=True)

    observation = (
        f"On {date_value}, {metric.replace('_', ' ')} {direction} by {abs(pct_diff)}% "
        f"({day_val:,.2f} vs. {base_val:,.2f} daily baseline)."
    )

    if top_driver:
        driver_dir = "increase" if top_driver["change_pct"] >= 0 else "drop"
        hypothesis = (
            f"The primary driver was {top_driver['dimension']} = '{top_driver['segment']}', "
            f"which experienced a {abs(top_driver['change_pct'])}% {driver_dir} "
            f"({top_driver['day_value']:,.2f} vs. {top_driver['baseline_value']:,.2f} baseline). "
            f"This points to a localized campaign, pricing, billing, or operational event in that segment."
        )
        action = (
            f"Audit {top_driver['dimension']} ('{top_driver['segment']}') activity around {date_value}—"
            f"inspect billing/payment logs, active promotions, or churn feedback tickets to replicate or mitigate."
        )
    else:
        hypothesis = f"Broad-based {direction} across all segments without a single isolated category."
        action = f"Cross-check platform-wide releases, pricing updates, or macro traffic shifts on {date_value}."

    return {
        "date": date_value,
        "metric": metric,
        "observation": observation,
        "root_cause_hypothesis": hypothesis,
        "recommended_action": action,
        "breakdown": breakdowns[:6],
    }
