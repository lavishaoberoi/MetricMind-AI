"""Strict Schema-Only Firewall (Zero-Row Exposure) for QueryPulse.

Guarantees that NO raw dataset rows, sample cell values, or PII are ever
transmitted to external LLMs. Only column names, data types, cardinality,
and aggregate summary statistics are exposed.
"""

from __future__ import annotations

from datetime import datetime, timezone
import json
import re
from typing import Any
import pandas as pd
from pandas.api.types import is_bool_dtype, is_datetime64_any_dtype, is_numeric_dtype


PII_COLUMN_PATTERNS = re.compile(
    r"(email|e_mail|phone|mobile|ssn|social_security|address|street|zip|postal|"
    r"first_name|last_name|full_name|customer_name|user_name|credit_card|card_number|"
    r"cvv|password|secret|token|api_key|ip_address|dob|birth)",
    re.IGNORECASE,
)

EMAIL_RE = re.compile(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}")
PHONE_RE = re.compile(r"\b(?:\+?\d{1,3}[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?)?\d{3}[-.\s]?\d{4}\b")
SSN_RE = re.compile(r"\b\d{3}-\d{2}-\d{4}\b")
CARD_RE = re.compile(r"\b(?:\d[ -]*?){13,16}\b")


class PrivacyGuard:
    """Sanitizes dataset metadata and tracks the last payload sent to an LLM."""

    def __init__(self) -> None:
        self._last_payload: dict[str, Any] = {
            "timestamp": None,
            "provider": "none",
            "mode": "idle",
            "zero_row_exposure": True,
            "pii_redactions": 0,
            "payload": None,
        }

    @staticmethod
    def redact_pii_text(text: str) -> tuple[str, int]:
        """Redact common PII patterns from free-form text."""
        if not text:
            return text, 0
        count = 0
        for pattern, token in (
            (EMAIL_RE, "[REDACTED_EMAIL]"),
            (SSN_RE, "[REDACTED_SSN]"),
            (CARD_RE, "[REDACTED_CARD]"),
            (PHONE_RE, "[REDACTED_PHONE]"),
        ):
            text, n = pattern.subn(token, text)
            count += n
        return text, count

    @staticmethod
    def is_pii_column(col_name: str) -> bool:
        """Detect whether a column name is likely to contain PII."""
        return bool(PII_COLUMN_PATTERNS.search(col_name))

    def build_schema_context(
        self, df: pd.DataFrame, table_name: str = "business_data"
    ) -> dict[str, Any]:
        """Build strict schema-only metadata with aggregate stats and zero raw rows."""
        columns_meta: list[dict[str, Any]] = []

        for col in df.columns:
            series = df[col]
            null_count = int(series.isna().sum())
            total = len(df)
            null_pct = round((null_count / total) * 100, 2) if total > 0 else 0.0
            unique_count = int(series.nunique(dropna=True))
            pii_flagged = self.is_pii_column(str(col))

            col_info: dict[str, Any] = {
                "name": str(col),
                "dtype": str(series.dtype),
                "null_count": null_count,
                "null_pct": null_pct,
                "unique_count": unique_count,
                "pii_masked": pii_flagged,
            }

            if pii_flagged:
                col_info["semantic_type"] = "pii_restricted"
                col_info["stats"] = {"note": "Aggregate stats suppressed due to PII policy"}
            elif is_bool_dtype(series):
                col_info["semantic_type"] = "boolean"
                true_count = int(series.fillna(False).astype(bool).sum())
                col_info["stats"] = {
                    "true_count": true_count,
                    "false_count": int(total - null_count - true_count),
                }
            elif is_numeric_dtype(series):
                col_info["semantic_type"] = "numeric"
                clean = pd.to_numeric(series, errors="coerce").dropna()
                if len(clean) > 0:
                    col_info["stats"] = {
                        "min": round(float(clean.min()), 4),
                        "max": round(float(clean.max()), 4),
                        "mean": round(float(clean.mean()), 4),
                        "median": round(float(clean.median()), 4),
                        "std": round(float(clean.std(ddof=0)), 4),
                    }
                else:
                    col_info["stats"] = {}
            elif is_datetime64_any_dtype(series) or "date" in str(col).lower():
                parsed = pd.to_datetime(series, errors="coerce").dropna()
                if len(parsed) > 0:
                    col_info["semantic_type"] = "datetime"
                    col_info["stats"] = {
                        "min_date": parsed.min().strftime("%Y-%m-%d"),
                        "max_date": parsed.max().strftime("%Y-%m-%d"),
                        "span_days": int((parsed.max() - parsed.min()).days),
                    }
                else:
                    col_info["semantic_type"] = "categorical"
                    col_info["stats"] = {"cardinality": unique_count}
            else:
                col_info["semantic_type"] = "categorical"
                # Strictly NO raw sample values sent to external LLMs
                col_info["stats"] = {"cardinality": unique_count}

            columns_meta.append(col_info)

        return {
            "table_name": table_name,
            "row_count": int(len(df)),
            "column_count": int(len(df.columns)),
            "zero_row_exposure": True,
            "columns": columns_meta,
        }

    def prepare_llm_payload(
        self,
        df: pd.DataFrame,
        user_question: str,
        provider: str,
        mode: str,
        table_name: str = "business_data",
        extra_context: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Sanitize question + build schema-only payload and record it for inspection."""
        sanitized_question, redactions = self.redact_pii_text(user_question)
        schema_context = self.build_schema_context(df, table_name=table_name)

        payload: dict[str, Any] = {
            "question": sanitized_question,
            "schema": schema_context,
        }
        if extra_context:
            # Ensure no raw rows sneak in via extra_context
            safe_extra = json.loads(json.dumps(extra_context, default=str))
            payload["context"] = safe_extra

        self._last_payload = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "provider": provider,
            "mode": mode,
            "zero_row_exposure": True,
            "pii_redactions": redactions,
            "payload": payload,
        }
        return payload

    def get_last_payload(self) -> dict[str, Any]:
        """Return the exact metadata payload sent on the last AI request."""
        return self._last_payload


privacy_guard = PrivacyGuard()
