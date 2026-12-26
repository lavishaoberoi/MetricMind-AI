"""Custom Business Glossary (Schema-Aware Semantic Layer) backed by SQLAlchemy."""

from __future__ import annotations

import json
import uuid
from typing import Any

from database import SessionLocal
from migrate_json import extract_required_columns, init_db_and_migrate
from models import DEFAULT_WORKSPACE_ID, GlossaryRule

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


def seed_defaults_for_workspace(workspace_id: str = DEFAULT_WORKSPACE_ID) -> None:
    init_db_and_migrate()
    db = SessionLocal()
    try:
        count = (
            db.query(GlossaryRule)
            .filter(GlossaryRule.workspace_id == workspace_id)
            .count()
        )
        if count == 0:
            for item in DEFAULT_GLOSSARY_TERMS:
                req_cols = extract_required_columns(item["sql_expression"], item["formula"])
                rule_id = (
                    item["id"]
                    if workspace_id == DEFAULT_WORKSPACE_ID
                    else f"{item['id']}_{workspace_id}"
                )
                db.add(
                    GlossaryRule(
                        id=rule_id,
                        workspace_id=workspace_id,
                        metric_name=item["term"],
                        plain_formula=item["formula"],
                        sql_expression=item["sql_expression"],
                        description=item["description"],
                        required_columns_json=json.dumps(req_cols),
                        is_active=True,
                    )
                )
            db.commit()
    finally:
        db.close()


def _rule_to_dict(rule: GlossaryRule, active_columns: list[str] | None = None) -> dict[str, Any]:
    req_cols = json.loads(rule.required_columns_json or "[]")
    out: dict[str, Any] = {
        "id": rule.id,
        "workspace_id": rule.workspace_id,
        "term": rule.metric_name,
        "formula": rule.plain_formula,
        "sql_expression": rule.sql_expression,
        "description": rule.description,
        "required_columns": req_cols,
        "active": bool(rule.is_active),
    }
    if active_columns is not None:
        col_set = {c.lower() for c in active_columns}
        missing = [c for c in req_cols if c.lower() not in col_set]
        out["missing_columns"] = missing
        out["compatible"] = len(missing) == 0
    return out


def list_glossary_terms(
    active_columns: list[str] | None = None,
    workspace_id: str = DEFAULT_WORKSPACE_ID,
) -> list[dict[str, Any]]:
    seed_defaults_for_workspace(workspace_id)
    db = SessionLocal()
    try:
        rules = (
            db.query(GlossaryRule)
            .filter(GlossaryRule.workspace_id == workspace_id)
            .all()
        )
        return [_rule_to_dict(r, active_columns=active_columns) for r in rules]
    finally:
        db.close()


def get_active_glossary_terms(
    active_columns: list[str] | None = None,
    workspace_id: str = DEFAULT_WORKSPACE_ID,
) -> list[dict[str, Any]]:
    all_terms = list_glossary_terms(active_columns=active_columns, workspace_id=workspace_id)
    return [
        t
        for t in all_terms
        if t.get("active", True) and (active_columns is None or t.get("compatible", True))
    ]


def add_glossary_term(
    term: str,
    formula: str,
    description: str = "",
    sql_expression: str = "",
    active_columns: list[str] | None = None,
    workspace_id: str = DEFAULT_WORKSPACE_ID,
) -> dict[str, Any]:
    seed_defaults_for_workspace(workspace_id)
    expr = sql_expression.strip() or formula.strip()
    req_cols = extract_required_columns(expr, formula)
    db = SessionLocal()
    try:
        rule = GlossaryRule(
            id=str(uuid.uuid4())[:8],
            workspace_id=workspace_id,
            metric_name=term.strip(),
            plain_formula=formula.strip(),
            sql_expression=expr,
            description=description.strip(),
            required_columns_json=json.dumps(req_cols),
            is_active=True,
        )
        db.add(rule)
        db.commit()
        db.refresh(rule)
        return _rule_to_dict(rule, active_columns=active_columns)
    finally:
        db.close()


def toggle_glossary_term(
    term_id: str,
    active_columns: list[str] | None = None,
    workspace_id: str = DEFAULT_WORKSPACE_ID,
) -> dict[str, Any] | None:
    init_db_and_migrate()
    db = SessionLocal()
    try:
        rule = (
            db.query(GlossaryRule)
            .filter(GlossaryRule.id == term_id, GlossaryRule.workspace_id == workspace_id)
            .first()
        )
        if not rule:
            return None
        rule.is_active = not bool(rule.is_active)
        db.commit()
        db.refresh(rule)
        return _rule_to_dict(rule, active_columns=active_columns)
    finally:
        db.close()


def delete_glossary_term(
    term_id: str,
    workspace_id: str = DEFAULT_WORKSPACE_ID,
) -> bool:
    init_db_and_migrate()
    db = SessionLocal()
    try:
        rule = (
            db.query(GlossaryRule)
            .filter(GlossaryRule.id == term_id, GlossaryRule.workspace_id == workspace_id)
            .first()
        )
        if not rule:
            return False
        db.delete(rule)
        db.commit()
        return True
    finally:
        db.close()
