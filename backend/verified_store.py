"""Verified Query Cache (Self-Learning Trust Layer) for MetricMind."""

from __future__ import annotations

import json
import re
import uuid
from datetime import datetime, timezone
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any

VERIFIED_PATH = Path(__file__).resolve().parent / "verified_queries.json"


def normalize_question(question: str) -> str:
    """Normalize a question for deterministic and near-identical matching."""
    cleaned = re.sub(r"[^a-z0-9\s]+", " ", question.lower())
    return re.sub(r"\s+", " ", cleaned).strip()


def _load_verified(path: Path = VERIFIED_PATH) -> list[dict[str, Any]]:
    if not path.exists():
        return []
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except Exception:
        return []


def _save_verified(items: list[dict[str, Any]], path: Path = VERIFIED_PATH) -> None:
    path.write_text(json.dumps(items, indent=2), encoding="utf-8")


def list_verified_queries(path: Path = VERIFIED_PATH) -> list[dict[str, Any]]:
    return _load_verified(path)


def save_verified_query(
    question: str,
    schema_hash: str,
    sql_query: str,
    chart_config: dict[str, Any],
    executive_summary: dict[str, str],
    path: Path = VERIFIED_PATH,
) -> dict[str, Any]:
    """Persist a verified metric definition for instant future cache hits."""
    items = _load_verified(path)
    norm = normalize_question(question)

    # Update existing entry if same normalized question + schema_hash
    for item in items:
        if item.get("schema_hash") == schema_hash and item.get("normalized_question") == norm:
            item["sql_query"] = sql_query
            item["chart_config"] = chart_config
            item["executive_summary"] = executive_summary
            item["verified_at"] = datetime.now(timezone.utc).isoformat()
            _save_verified(items, path)
            return item

    entry = {
        "id": str(uuid.uuid4())[:8],
        "question": question.strip(),
        "normalized_question": norm,
        "schema_hash": schema_hash,
        "sql_query": sql_query,
        "chart_config": chart_config,
        "executive_summary": executive_summary,
        "verified_at": datetime.now(timezone.utc).isoformat(),
    }
    items.append(entry)
    _save_verified(items, path)
    return entry


def find_verified_match(
    question: str,
    schema_hash: str,
    similarity_threshold: float = 0.88,
    path: Path = VERIFIED_PATH,
) -> dict[str, Any] | None:
    """Return an exact or near-identical verified query for the same dataset schema."""
    items = _load_verified(path)
    norm = normalize_question(question)
    if not norm:
        return None

    best_item: dict[str, Any] | None = None
    best_score = 0.0

    for item in items:
        if item.get("schema_hash") != schema_hash:
            continue
        candidate = item.get("normalized_question", "")
        if candidate == norm:
            return item
        score = SequenceMatcher(None, norm, candidate).ratio()
        if score >= similarity_threshold and score > best_score:
            best_score = score
            best_item = item

    return best_item
