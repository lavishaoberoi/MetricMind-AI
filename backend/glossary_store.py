"""Custom Business Glossary (Semantic Layer) persistence for MetricMind."""

from __future__ import annotations

import json
import uuid
from pathlib import Path
from typing import Any

GLOSSARY_PATH = Path(__file__).resolve().parent / "glossary.json"

DEFAULT_GLOSSARY_TERMS: list[dict[str, Any]] = [
    {
        "id": "net-revenue",
        "term": "Net Revenue",
        "formula": "Revenue - Refunds",
        "sql_expression": "SUM(revenue - refunds)",
        "description": "Total revenue net of customer refunds and billing reversals.",
        "active": True,
    },
    {
        "id": "high-churn-risk",
        "term": "High Churn Risk",
        "formula": "Churn Rate > 5%",
        "sql_expression": "churn > 5.0",
        "description": "Segments or periods where customer churn exceeds the 5% executive threshold.",
        "active": True,
    },
    {
        "id": "gross-margin",
        "term": "Gross Margin",
        "formula": "(Revenue - CAC - Refunds) / Revenue",
        "sql_expression": "(SUM(revenue - cac - refunds) / NULLIF(SUM(revenue), 0)) * 100",
        "description": "Percentage margin after subtracting customer acquisition cost and refunds.",
        "active": True,
    },
]


def _ensure_glossary_file() -> list[dict[str, Any]]:
    if not GLOSSARY_PATH.exists():
        GLOSSARY_PATH.write_text(
            json.dumps(DEFAULT_GLOSSARY_TERMS, indent=2), encoding="utf-8"
        )
        return list(DEFAULT_GLOSSARY_TERMS)
    try:
        data = json.loads(GLOSSARY_PATH.read_text(encoding="utf-8"))
        if isinstance(data, list) and len(data) > 0:
            return data
    except Exception:
        pass
    GLOSSARY_PATH.write_text(json.dumps(DEFAULT_GLOSSARY_TERMS, indent=2), encoding="utf-8")
    return list(DEFAULT_GLOSSARY_TERMS)


def list_glossary_terms(path: Path = GLOSSARY_PATH) -> list[dict[str, Any]]:
    if path == GLOSSARY_PATH:
        return _ensure_glossary_file()
    if not path.exists():
        return []
    return json.loads(path.read_text(encoding="utf-8"))


def get_active_glossary_terms(path: Path = GLOSSARY_PATH) -> list[dict[str, Any]]:
    return [t for t in list_glossary_terms(path) if t.get("active", True)]


def save_glossary_terms(terms: list[dict[str, Any]], path: Path = GLOSSARY_PATH) -> None:
    path.write_text(json.dumps(terms, indent=2), encoding="utf-8")


def add_glossary_term(
    term: str,
    formula: str,
    description: str = "",
    sql_expression: str = "",
    path: Path = GLOSSARY_PATH,
) -> dict[str, Any]:
    terms = list_glossary_terms(path)
    entry = {
        "id": str(uuid.uuid4())[:8],
        "term": term.strip(),
        "formula": formula.strip(),
        "sql_expression": sql_expression.strip() or formula.strip(),
        "description": description.strip(),
        "active": True,
    }
    terms.append(entry)
    save_glossary_terms(terms, path)
    return entry


def toggle_glossary_term(term_id: str, path: Path = GLOSSARY_PATH) -> dict[str, Any] | None:
    terms = list_glossary_terms(path)
    updated = None
    for t in terms:
        if t.get("id") == term_id:
            t["active"] = not bool(t.get("active", True))
            updated = t
            break
    if updated is not None:
        save_glossary_terms(terms, path)
    return updated


def delete_glossary_term(term_id: str, path: Path = GLOSSARY_PATH) -> bool:
    terms = list_glossary_terms(path)
    next_terms = [t for t in terms if t.get("id") != term_id]
    if len(next_terms) == len(terms):
        return False
    save_glossary_terms(next_terms, path)
    return True
