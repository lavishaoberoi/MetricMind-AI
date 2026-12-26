"""Verified Query Cache (Self-Learning Trust Layer) backed by SQLAlchemy."""

from __future__ import annotations

import json
import re
import uuid
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any

from database import SessionLocal
from migrate_json import init_db_and_migrate
from models import DEFAULT_WORKSPACE_ID, VerifiedQuery


def normalize_question(question: str) -> str:
    """Normalize a question for deterministic and near-identical matching."""
    cleaned = re.sub(r"[^a-z0-9\s]+", " ", question.lower())
    return re.sub(r"\s+", " ", cleaned).strip()


def _vq_to_dict(vq: VerifiedQuery) -> dict[str, Any]:
    return {
        "id": vq.id,
        "workspace_id": vq.workspace_id,
        "question": vq.question,
        "normalized_question": vq.normalized_question,
        "schema_hash": vq.schema_hash,
        "sql_query": vq.sql_query,
        "chart_config": json.loads(vq.chart_config_json or "{}"),
        "executive_summary": json.loads(vq.executive_summary_json or "{}"),
        "hit_count": int(vq.hit_count),
        "verified_at": vq.created_at.isoformat() if vq.created_at else None,
    }


def list_verified_queries(workspace_id: str = DEFAULT_WORKSPACE_ID) -> list[dict[str, Any]]:
    init_db_and_migrate()
    db = SessionLocal()
    try:
        rows = (
            db.query(VerifiedQuery)
            .filter(VerifiedQuery.workspace_id == workspace_id)
            .all()
        )
        return [_vq_to_dict(r) for r in rows]
    finally:
        db.close()


def save_verified_query(
    question: str,
    schema_hash: str,
    sql_query: str,
    chart_config: dict[str, Any],
    executive_summary: dict[str, str],
    workspace_id: str = DEFAULT_WORKSPACE_ID,
    path: Path | None = None,
) -> dict[str, Any]:
    """Persist a verified metric definition in SQLAlchemy for instant future cache hits."""
    init_db_and_migrate()
    norm = normalize_question(question)
    db = SessionLocal()
    try:
        existing = (
            db.query(VerifiedQuery)
            .filter(
                VerifiedQuery.workspace_id == workspace_id,
                VerifiedQuery.schema_hash == schema_hash,
                VerifiedQuery.normalized_question == norm,
            )
            .first()
        )
        if existing:
            existing.sql_query = sql_query
            existing.chart_config_json = json.dumps(chart_config)
            existing.executive_summary_json = json.dumps(executive_summary)
            db.commit()
            db.refresh(existing)
            return _vq_to_dict(existing)

        vq = VerifiedQuery(
            id=str(uuid.uuid4())[:8],
            workspace_id=workspace_id,
            schema_hash=schema_hash,
            normalized_question=norm,
            question=question.strip(),
            sql_query=sql_query,
            chart_config_json=json.dumps(chart_config),
            executive_summary_json=json.dumps(executive_summary),
            hit_count=0,
        )
        db.add(vq)
        db.commit()
        db.refresh(vq)
        return _vq_to_dict(vq)
    finally:
        db.close()


def find_verified_match(
    question: str,
    schema_hash: str,
    similarity_threshold: float = 0.88,
    workspace_id: str = DEFAULT_WORKSPACE_ID,
    path: Path | None = None,
) -> dict[str, Any] | None:
    """Return an exact or near-identical verified query for the same dataset schema."""
    init_db_and_migrate()
    norm = normalize_question(question)
    if not norm:
        return None

    db = SessionLocal()
    try:
        candidates = (
            db.query(VerifiedQuery)
            .filter(
                VerifiedQuery.workspace_id == workspace_id,
                VerifiedQuery.schema_hash == schema_hash,
            )
            .all()
        )
        best_item: VerifiedQuery | None = None
        best_score = 0.0

        for item in candidates:
            if item.normalized_question == norm:
                item.hit_count = int(item.hit_count) + 1
                db.commit()
                db.refresh(item)
                return _vq_to_dict(item)
            score = SequenceMatcher(None, norm, item.normalized_question).ratio()
            if score >= similarity_threshold and score > best_score:
                best_score = score
                best_item = item

        if best_item is not None:
            best_item.hit_count = int(best_item.hit_count) + 1
            db.commit()
            db.refresh(best_item)
            return _vq_to_dict(best_item)
        return None
    finally:
        db.close()
