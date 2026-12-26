"""Unified Hybrid LLM Router & Deterministic Local Fallback Engine for MetricMind.

Supports:
1. Cloud Mode (.env GEMINI_API_KEY or OPENAI_API_KEY, with deterministic fallback)
2. Enterprise BYOK (volatile X-Custom-API-Key header, never persisted to disk)
3. Air-Gapped Local Mode (Ollama at http://localhost:11434)
"""

from __future__ import annotations

import json
import os
import re
from dataclasses import dataclass
from typing import Any

import httpx
import pandas as pd

from privacy_guard import privacy_guard


@dataclass
class AIConfig:
    mode: str = "cloud"  # "cloud" | "byok" | "ollama"
    provider: str = "auto"  # "auto" | "gemini" | "openai" | "ollama" | "local_fallback"
    api_key: str | None = None
    ollama_url: str = "http://localhost:11434"
    ollama_model: str = "qwen2.5-coder"


def resolve_ai_config(
    mode: str | None = None,
    provider: str | None = None,
    custom_api_key: str | None = None,
    ollama_url: str | None = None,
    ollama_model: str | None = None,
) -> AIConfig:
    """Resolve effective AI configuration from request headers and .env."""
    resolved_mode = (mode or "cloud").lower().strip()
    resolved_provider = (provider or "auto").lower().strip()

    if resolved_mode == "ollama":
        return AIConfig(
            mode="ollama",
            provider="ollama",
            ollama_url=(ollama_url or os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")).rstrip("/"),
            ollama_model=ollama_model or os.getenv("OLLAMA_MODEL", "qwen2.5-coder"),
        )

    if resolved_mode == "byok" and custom_api_key:
        chosen = resolved_provider if resolved_provider in ("gemini", "openai") else "gemini"
        return AIConfig(
            mode="byok",
            provider=chosen,
            api_key=custom_api_key.strip(),
        )

    # Cloud mode using .env keys
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    openai_key = os.getenv("OPENAI_API_KEY", "").strip()

    if resolved_provider == "gemini" and gemini_key:
        return AIConfig(mode="cloud", provider="gemini", api_key=gemini_key)
    if resolved_provider == "openai" and openai_key:
        return AIConfig(mode="cloud", provider="openai", api_key=openai_key)
    if resolved_provider == "auto":
        if gemini_key:
            return AIConfig(mode="cloud", provider="gemini", api_key=gemini_key)
        if openai_key:
            return AIConfig(mode="cloud", provider="openai", api_key=openai_key)

    return AIConfig(mode="cloud", provider="local_fallback")


def _call_gemini(prompt: str, api_key: str) -> str:
    from google import genai

    client = genai.Client(api_key=api_key)
    response = client.models.generate_content(
        model="gemini-2.5-flash",
        contents=prompt,
    )
    return (response.text or "").strip()


def _call_openai(prompt: str, api_key: str) -> str:
    from openai import OpenAI

    client = OpenAI(api_key=api_key)
    response = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[
            {"role": "system", "content": "You are an expert enterprise BI & DuckDB SQL analyst."},
            {"role": "user", "content": prompt},
        ],
        temperature=0.1,
    )
    return (response.choices[0].message.content or "").strip()


def _call_ollama(prompt: str, base_url: str, model: str) -> str:
    url = f"{base_url}/api/chat"
    with httpx.Client(timeout=45.0) as client:
        resp = client.post(
            url,
            json={
                "model": model,
                "messages": [
                    {"role": "system", "content": "You are an expert enterprise BI & DuckDB SQL analyst."},
                    {"role": "user", "content": prompt},
                ],
                "stream": False,
                "options": {"temperature": 0.1},
            },
        )
        resp.raise_for_status()
        data = resp.json()
        return str(data.get("message", {}).get("content", "")).strip()


def _extract_json_block(text: str) -> dict[str, Any] | None:
    cleaned = text.strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned).strip()
    try:
        parsed = json.loads(cleaned)
        if isinstance(parsed, dict):
            return parsed
    except Exception:
        match = re.search(r"\{.*\}", cleaned, flags=re.DOTALL)
        if match:
            try:
                parsed = json.loads(match.group(0))
                if isinstance(parsed, dict):
                    return parsed
            except Exception:
                return None
    return None


def _match_glossary_metric(
    q: str, glossary_terms: list[dict[str, Any]] | None, cols: dict[str, Any]
) -> tuple[str | None, str | None, str | None]:
    """Match active Business Glossary terms to SQL expressions or WHERE filters.

    Only applies a glossary rule if its referenced columns exist in the active dataset.
    """
    if not glossary_terms:
        return None, None, None

    matched_expr: str | None = None
    matched_alias: str | None = None
    matched_filter: str | None = None
    col_set = set(cols.keys())
    sql_keywords = {"sum", "avg", "min", "max", "count", "nullif", "round", "case", "when", "then", "else", "end", "and", "or", "not"}

    for item in glossary_terms:
        if not item.get("active", True):
            continue
        term = str(item.get("term", "")).strip()
        if not term:
            continue
        if term.lower() in q:
            sql_expr = str(item.get("sql_expression", "")).strip()
            formula = str(item.get("formula", "")).strip()
            safe_alias = re.sub(r"[^a-z0-9_]+", "_", term.lower()).strip("_") or "custom_metric"

            # Verify referenced identifiers in sql_expr exist in active dataset
            expr_to_check = sql_expr or formula.lower()
            ident_tokens = {
                tok.lower()
                for tok in re.findall(r"\b[a-zA-Z_][a-zA-Z0-9_]*\b", expr_to_check)
                if tok.lower() not in sql_keywords
            }
            if ident_tokens and not ident_tokens.issubset(col_set):
                continue

            if any(op in (sql_expr or formula) for op in (">", "<", "=")) and "sum(" not in sql_expr.lower():
                matched_filter = sql_expr or formula
            elif sql_expr:
                matched_expr = f"ROUND({sql_expr}, 2)"
                matched_alias = safe_alias
            elif "revenue" in formula.lower() and "refund" in formula.lower() and "cac" in formula.lower() and "revenue" in col_set and "refunds" in col_set and "cac" in col_set:
                matched_expr = "ROUND((SUM(revenue - cac - refunds) / NULLIF(SUM(revenue), 0)) * 100, 2)"
                matched_alias = safe_alias
            elif "revenue" in formula.lower() and "refund" in formula.lower() and "revenue" in col_set and "refunds" in col_set:
                matched_expr = "ROUND(SUM(revenue - refunds), 2)"
                matched_alias = safe_alias

    return matched_expr, matched_alias, matched_filter


def _extract_prior_context(
    conversation_history: list[dict[str, str]] | None, cols: dict[str, Any]
) -> tuple[str | None, str | None, list[str]]:
    """Extract prior metric, grouping dimension, and WHERE clauses from last turns."""
    if not conversation_history:
        return None, None, []
    last_sql = str(conversation_history[-1].get("sql", ""))
    last_q = str(conversation_history[-1].get("question", "")).lower()

    prior_metric = None
    for col in cols:
        if re.search(rf"\b{re.escape(col)}\b", last_sql, re.IGNORECASE):
            if cols[col].get("semantic_type") == "numeric":
                prior_metric = col
                break

    prior_group = None
    grp_match = re.search(r"GROUP BY\s+([a-zA-Z0-9_]+)", last_sql, re.IGNORECASE)
    if grp_match:
        cand = grp_match.group(1)
        if cand in cols and cols[cand].get("semantic_type") == "categorical":
            prior_group = cand
    if not prior_group:
        for col in cols:
            if cols[col].get("semantic_type") == "categorical" and col.replace("_", " ") in last_q:
                prior_group = col
                break

    prior_wheres: list[str] = []
    where_match = re.search(r"\bWHERE\s+(.+?)(?:\bGROUP BY\b|\bORDER BY\b|\bLIMIT\b|$)", last_sql, re.IGNORECASE)
    if where_match:
        prior_wheres.append(where_match.group(1).strip())

    return prior_metric, prior_group, prior_wheres


def _extract_region_or_segment_filter(q: str, cols: dict[str, Any]) -> list[str]:
    """Detect common filter phrases like 'only Europe', 'North America', 'West region'."""
    filters: list[str] = []
    if "region" in cols:
        region_aliases = {
            "north america": "North America",
            "west": "North America",
            "us": "North America",
            "europe": "Europe",
            "emea": "Europe",
            "apac": "APAC",
            "asia": "APAC",
            "latam": "LATAM",
        }
        for key, val in region_aliases.items():
            if re.search(rf"\b{re.escape(key)}\b", q):
                filters.append(f"region = '{val}'")
                break
    if "channel" in cols:
        for ch in ("Organic Search", "Paid Social", "Enterprise Sales", "Partner Referral", "Email"):
            if ch.lower() in q:
                filters.append(f"channel = '{ch}'")
                break
    if "product_category" in cols:
        for cat in ("SaaS Core", "Enterprise Add-on", "Analytics Suite", "API Usage", "Support Tier"):
            if cat.lower() in q:
                filters.append(f"product_category = '{cat}'")
                break
    return filters


def _deterministic_sql_fallback(
    question: str,
    schema: dict[str, Any],
    glossary_terms: list[dict[str, Any]] | None = None,
    conversation_history: list[dict[str, str]] | None = None,
) -> dict[str, Any]:
    """Generate accurate DuckDB SQL and chart recommendation without external LLMs."""
    q = question.lower()
    table = schema.get("table_name", "business_data")
    cols = {c["name"]: c for c in schema.get("columns", [])}
    col_names = list(cols.keys())

    numeric_cols = [c["name"] for c in schema.get("columns", []) if c.get("semantic_type") == "numeric"]
    cat_cols = [c["name"] for c in schema.get("columns", []) if c.get("semantic_type") == "categorical"]
    date_cols = [c["name"] for c in schema.get("columns", []) if c.get("semantic_type") == "datetime"]

    date_col = date_cols[0] if date_cols else None
    default_metric = "revenue" if "revenue" in cols else (numeric_cols[0] if numeric_cols else col_names[0])

    is_followup = bool(conversation_history) and any(
        k in q for k in ("now ", "filter", "only ", "break it down", "instead", "that ", "those ", "same ")
    )
    prior_metric, prior_group, prior_wheres = (
        _extract_prior_context(conversation_history, cols) if is_followup else (None, None, [])
    )

    # Check Business Glossary match first
    glossary_expr, glossary_alias, glossary_filter = _match_glossary_metric(q, glossary_terms, cols)

    # Identify target metric from question (matching exact, spaced, or partial tokens)
    metric = prior_metric or default_metric
    q_tokens = [t for t in re.findall(r"[a-z0-9]+", q) if len(t) >= 3]
    q_token_set = set(q_tokens)
    for nc in numeric_cols:
        nc_spaced = nc.replace("_", " ")
        if nc_spaced in q or nc in q:
            metric = nc
            break
        nc_tokens = [t for t in nc.split("_") if len(t) >= 3]
        if any(t in q_token_set or t in q for t in nc_tokens) or any(
            len(qt) >= 4 and qt in nc for qt in q_tokens
        ):
            metric = nc
            break

    is_count = any(k in q for k in ("how many", "count ", "number of"))
    is_rate = (
        metric in ("churn", "cac", "income")
        or any(k in metric for k in ("rate", "pct", "avg", "mean", "margin"))
        or any(k in q for k in ("avg ", "average ", "mean "))
    )
    agg_fn = "AVG" if is_rate else "SUM"
    if is_count and not glossary_expr:
        metric_expr = "COUNT(*)"
        metric_alias = "record_count"
    else:
        metric_expr = glossary_expr or f"ROUND({agg_fn}({metric}), 2)"
        metric_alias = glossary_alias or (f"avg_{metric}" if is_rate else f"total_{metric}")

    # Detect explicit Top N limit (e.g., "top 5", "highest", "lowest")
    top_match = re.search(r"\btop\s+(\d+)\b", q)
    if top_match:
        limit_n = max(1, min(int(top_match.group(1)), 100))
    elif any(k in q for k in ("top ", "highest", "lowest", "best", "worst")):
        limit_n = 10
    else:
        limit_n = 50

    # Build WHERE clause from follow-up filters + glossary filters
    where_parts: list[str] = list(prior_wheres) if is_followup else []
    where_parts.extend(_extract_region_or_segment_filter(q, cols))
    if glossary_filter:
        where_parts.append(glossary_filter)
    # Deduplicate WHERE parts
    seen_w: set[str] = set()
    unique_wheres = [w for w in where_parts if not (w in seen_w or seen_w.add(w))]
    where_sql = f" WHERE {' AND '.join(unique_wheres)}" if unique_wheres else ""

    # Identify grouping dimension (categorical or low-cardinality numeric)
    low_card_nums = [
        c["name"]
        for c in schema.get("columns", [])
        if c.get("semantic_type") == "numeric" and int(c.get("unique_count", 999)) <= 15
    ]
    all_dims = cat_cols + low_card_nums

    group_col = None
    for cc in all_dims:
        cc_spaced = cc.replace("_", " ")
        if cc_spaced in q or cc in q:
            group_col = cc
            break
        cc_tokens = [t for t in cc.split("_") if len(t) >= 3]
        if any(t in q_token_set for t in cc_tokens) or any(
            len(qt) >= 4 and qt in cc for qt in q_tokens
        ):
            group_col = cc
            break
    if not group_col and is_followup and prior_group:
        group_col = prior_group

    # Heatmap if 2 categorical dimensions mentioned
    mentioned_cats = [
        cc
        for cc in cat_cols
        if cc.replace("_", " ") in q
        or cc in q
        or any(len(qt) >= 4 and qt in cc for qt in q_tokens)
    ]
    if len(mentioned_cats) >= 2 or ("heatmap" in q and len(cat_cols) >= 2):
        c1 = mentioned_cats[0] if len(mentioned_cats) >= 1 else cat_cols[0]
        c2 = mentioned_cats[1] if len(mentioned_cats) >= 2 else cat_cols[1]
        sql = (
            f"SELECT {c1}, {c2}, {metric_expr} AS {metric_alias} "
            f"FROM {table}{where_sql} GROUP BY {c1}, {c2} ORDER BY {metric_alias} DESC"
        )
        return {"sql": sql, "chart_type": "heatmap", "x_col": c1, "y_col": c2, "z_col": metric_alias}

    # Scatter if comparing two numeric metrics ("vs", "correlation", "scatter", "relationship")
    mentioned_nums = [
        nc
        for nc in numeric_cols
        if nc.replace("_", " ") in q
        or nc in q
        or any(t in q_token_set for t in nc.split("_") if len(t) >= 3)
        or any(len(qt) >= 4 and qt in nc for qt in q_tokens)
    ]
    if (len(mentioned_nums) >= 2 and any(k in q for k in ("vs", "versus", "correlat", "scatter", "relationship", "against"))):
        x_m, y_m = mentioned_nums[0], mentioned_nums[1]
        dim = group_col or (cat_cols[0] if cat_cols else None)
        if dim:
            sql = (
                f"SELECT {dim}, ROUND(AVG({x_m}), 2) AS {x_m}, ROUND(AVG({y_m}), 2) AS {y_m} "
                f"FROM {table}{where_sql} GROUP BY {dim}"
            )
            return {"sql": sql, "chart_type": "scatter", "x_col": x_m, "y_col": y_m, "label_col": dim}
        sql = f"SELECT {x_m}, {y_m} FROM {table}{where_sql} LIMIT 300"
        return {"sql": sql, "chart_type": "scatter", "x_col": x_m, "y_col": y_m}

    # Time-series trend
    if date_col and any(k in q for k in ("trend", "over time", "monthly", "month", "daily", "week", "growth", "time")):
        if "month" in q:
            sql = (
                f"SELECT STRFTIME(TRY_CAST({date_col} AS DATE), '%Y-%m') AS period, "
                f"{metric_expr} AS {metric_alias} "
                f"FROM {table}{where_sql} GROUP BY period ORDER BY period ASC"
            )
            return {"sql": sql, "chart_type": "line", "x_col": "period", "y_col": metric_alias}
        sql = (
            f"SELECT {date_col}, {metric_expr} AS {metric_alias} "
            f"FROM {table}{where_sql} GROUP BY {date_col} ORDER BY {date_col} ASC"
        )
        return {"sql": sql, "chart_type": "line", "x_col": date_col, "y_col": metric_alias}

    # Categorical breakdown
    if group_col or all_dims:
        dim = group_col or all_dims[0]
        order_dir = "ASC" if any(k in q for k in ("lowest", "worst", "bottom", "least", "min ")) else "DESC"
        if is_count and not glossary_expr:
            sql = (
                f"SELECT {dim}, COUNT(*) AS record_count "
                f"FROM {table}{where_sql} GROUP BY {dim} ORDER BY record_count {order_dir} LIMIT {limit_n}"
            )
        else:
            sql = (
                f"SELECT {dim}, {metric_expr} AS {metric_alias}, COUNT(*) AS record_count "
                f"FROM {table}{where_sql} GROUP BY {dim} ORDER BY {metric_alias} {order_dir} LIMIT {limit_n}"
            )
        return {"sql": sql, "chart_type": "bar", "x_col": dim, "y_col": metric_alias}

    # Clean numeric summary fallback if no categorical/date dimensions exist
    if numeric_cols:
        sql = (
            f"SELECT COUNT(*) AS total_rows, ROUND(SUM({metric}), 2) AS total_{metric}, "
            f"ROUND(AVG({metric}), 2) AS avg_{metric} FROM {table}{where_sql}"
        )
        return {"sql": sql, "chart_type": "bar", "x_col": "total_rows", "y_col": f"total_{metric}"}

    sql = f"SELECT * FROM {table} LIMIT 50"
    return {"sql": sql, "chart_type": "bar", "x_col": col_names[0], "y_col": col_names[0]}


def generate_sql_plan(
    df: pd.DataFrame,
    question: str,
    config: AIConfig,
    error_history: list[str] | None = None,
    glossary_terms: list[dict[str, Any]] | None = None,
    conversation_history: list[dict[str, str]] | None = None,
) -> dict[str, Any]:
    """Generate a DuckDB SELECT query and chart plan using schema-only metadata."""
    extra: dict[str, Any] = {}
    if error_history:
        extra["previous_sql_errors"] = error_history
    if glossary_terms:
        extra["business_glossary"] = [
            {"term": t.get("term"), "formula": t.get("formula"), "sql_expression": t.get("sql_expression")}
            for t in glossary_terms
            if t.get("active", True)
        ]
    if conversation_history:
        # Strictly pass only prior questions + SQL (zero raw rows) for last 3 turns
        extra["conversation_context"] = [
            {"question": str(turn.get("question", "")), "sql": str(turn.get("sql", ""))}
            for turn in conversation_history[-3:]
        ]

    payload = privacy_guard.prepare_llm_payload(
        df=df,
        user_question=question,
        provider=config.provider,
        mode=config.mode,
        extra_context=extra or None,
    )
    schema = payload["schema"]

    if config.provider == "local_fallback":
        plan = _deterministic_sql_fallback(
            payload["question"],
            schema,
            glossary_terms=glossary_terms,
            conversation_history=conversation_history,
        )
        plan["provider_used"] = "local_fallback"
        return plan

    prompt = (
        "You are an enterprise BI assistant generating a single read-only DuckDB SELECT query.\n"
        "STRICT RULES:\n"
        "1. Output ONLY valid JSON with keys: sql, chart_type, x_col, y_col, z_col (optional).\n"
        "2. chart_type must be one of: line, bar, scatter, heatmap.\n"
        "3. Use ONLY the table name and columns provided in the schema below.\n"
        "4. Query MUST be read-only (SELECT or WITH ... SELECT). No semicolons at the end.\n"
        "5. If date columns are strings (YYYY-MM-DD), cast with CAST(col AS DATE) for date functions.\n"
        "6. Follow any business_glossary formulas and conversation_context follow-up filters.\n\n"
        f"METADATA PAYLOAD (ZERO-ROW EXPOSURE):\n{json.dumps(payload, indent=2)}\n"
    )

    try:
        if config.provider == "gemini" and config.api_key:
            raw = _call_gemini(prompt, config.api_key)
        elif config.provider == "openai" and config.api_key:
            raw = _call_openai(prompt, config.api_key)
        elif config.provider == "ollama":
            raw = _call_ollama(prompt, config.ollama_url, config.ollama_model)
        else:
            raw = ""

        parsed = _extract_json_block(raw) if raw else None
        if parsed and parsed.get("sql"):
            parsed["provider_used"] = config.provider
            return parsed
    except Exception as exc:
        if config.mode in ("byok", "ollama"):
            raise RuntimeError(f"{config.provider.upper()} provider error: {exc}") from exc

    plan = _deterministic_sql_fallback(
        payload["question"],
        schema,
        glossary_terms=glossary_terms,
        conversation_history=conversation_history,
    )
    plan["provider_used"] = "local_fallback"
    return plan


def build_executive_insight(
    question: str,
    sql: str,
    rows: list[dict[str, Any]],
    columns: list[str],
    config: AIConfig,
    df: pd.DataFrame,
) -> dict[str, str]:
    """Produce an Observation -> Root Cause Hypothesis -> Recommended Action card.

    Uses only aggregate result summaries (never raw source dataset rows).
    """
    if not rows:
        return {
            "observation": f"The query for '{question}' returned 0 matching rows.",
            "root_cause_hypothesis": "Filters or grouping conditions did not match any records in the active dataset.",
            "recommended_action": "Broaden the date range or verify category names in the Data Schema drawer.",
        }

    # Summarize aggregated query output safely
    num_cols = [c for c in columns if isinstance(rows[0].get(c), (int, float))]
    dim_cols = [c for c in columns if c not in num_cols]

    if num_cols and dim_cols:
        metric_col = num_cols[0]
        dim_col = dim_cols[0]
        sorted_rows = sorted(
            [r for r in rows if r.get(metric_col) is not None],
            key=lambda r: float(r[metric_col]),
            reverse=True,
        )
        top = sorted_rows[0] if sorted_rows else rows[0]
        bottom = sorted_rows[-1] if sorted_rows else rows[-1]
        vals = [float(r[metric_col]) for r in sorted_rows]
        avg_val = sum(vals) / len(vals) if vals else 0.0
        spread_pct = (
            ((float(top[metric_col]) - float(bottom[metric_col])) / abs(float(bottom[metric_col])) * 100)
            if bottom.get(metric_col) not in (0, None)
            else 0.0
        )

        observation = (
            f"Across {len(rows)} {dim_col.replace('_', ' ')} segments, {top[dim_col]} leads "
            f"{metric_col.replace('_', ' ')} at {float(top[metric_col]):,.2f}, while {bottom[dim_col]} "
            f"trails at {float(bottom[metric_col]):,.2f} (average: {avg_val:,.2f})."
        )
        hypothesis = (
            f"The {spread_pct:,.1f}% spread between {top[dim_col]} and {bottom[dim_col]} suggests "
            f"concentrated demand, pricing/mix differences, or channel efficiency variance."
        )
        action = (
            f"Benchmark {top[dim_col]}'s acquisition and retention playbook, and audit {bottom[dim_col]} "
            f"for conversion bottlenecks or elevated churn/refund exposure."
        )
    elif num_cols:
        metric_col = num_cols[0]
        vals = [float(r[metric_col]) for r in rows if r.get(metric_col) is not None]
        first_v, last_v = vals[0], vals[-1]
        delta_pct = ((last_v - first_v) / abs(first_v) * 100) if first_v != 0 else 0.0
        direction = "increased" if delta_pct >= 0 else "decreased"
        observation = (
            f"{metric_col.replace('_', ' ').title()} {direction} by {abs(delta_pct):.1f}% across "
            f"{len(vals)} periods (from {first_v:,.2f} to {last_v:,.2f}, peak {max(vals):,.2f})."
        )
        hypothesis = (
            "Directional movement reflects either seasonal demand shifts, campaign scaling, or "
            "localized operational anomalies."
        )
        action = (
            "Inspect the Anomaly Detection tab for statistical outliers (>2.5σ) and drill into "
            "region/channel mix during peak inflection dates."
        )
    else:
        observation = f"Returned {len(rows)} aggregated records across {', '.join(columns)}."
        hypothesis = "Categorical distribution reflects current dataset segmentation."
        action = "Combine this breakdown with a numeric KPI (revenue, refunds, churn) for deeper prioritization."

    # Optionally refine with LLM if external provider is active (still zero raw dataset rows)
    if config.provider in ("gemini", "openai", "ollama"):
        try:
            agg_summary = {
                "question": question,
                "row_count_returned": len(rows),
                "columns": columns,
                "top_5_aggregated_rows": rows[:5],
            }
            prompt = (
                "Summarize these aggregated BI query results into JSON with exact keys: "
                "observation, root_cause_hypothesis, recommended_action (1-2 crisp executive sentences each).\n"
                f"Data:\n{json.dumps(agg_summary, default=str)}"
            )
            if config.provider == "gemini" and config.api_key:
                raw = _call_gemini(prompt, config.api_key)
            elif config.provider == "openai" and config.api_key:
                raw = _call_openai(prompt, config.api_key)
            else:
                raw = _call_ollama(prompt, config.ollama_url, config.ollama_model)
            parsed = _extract_json_block(raw)
            if parsed and all(k in parsed for k in ("observation", "root_cause_hypothesis", "recommended_action")):
                return {
                    "observation": str(parsed["observation"]),
                    "root_cause_hypothesis": str(parsed["root_cause_hypothesis"]),
                    "recommended_action": str(parsed["recommended_action"]),
                }
        except Exception:
            pass

    return {
        "observation": observation,
        "root_cause_hypothesis": hypothesis,
        "recommended_action": action,
    }
