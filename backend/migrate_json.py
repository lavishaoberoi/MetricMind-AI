"""Auto-migration from legacy flat JSON files into SQLAlchemy tables on startup."""

from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from database import Base, SessionLocal, engine
from models import (
    DEFAULT_WORKSPACE_ID,
    DatasetRecord,
    GlossaryRule,
    NotebookCell,
    VerifiedQuery,
    Workspace,
)

BASE_DIR = Path(__file__).resolve().parent
LEGACY_DATASETS_META = BASE_DIR / "datasets_meta.json"
LEGACY_GLOSSARY = BASE_DIR / "glossary.json"
LEGACY_VERIFIED = BASE_DIR / "verified_queries.json"

SQL_STOPWORDS = {
    "sum", "avg", "min", "max", "count", "nullif", "round", "case", "when",
    "then", "else", "end", "and", "or", "not", "as", "distinct", "coalesce",
    "cast", "try_cast", "date", "strftime", "filter", "where", "null", "true", "false",
}


def extract_required_columns(sql_expression: str, plain_formula: str = "") -> list[str]:
    """Parse referenced column identifiers from a SQL expression (or formula)."""
    src = (sql_expression or "").strip() or (plain_formula or "").strip().lower()
    tokens = re.findall(r"\b([a-zA-Z_][a-zA-Z0-9_]*)\b", src)
    seen: set[str] = set()
    cols: list[str] = []
    for tok in tokens:
        low = tok.lower()
        if low in SQL_STOPWORDS or low in seen:
            continue
        seen.add(low)
        cols.append(low)
    return cols


def _parse_dt(val: Any) -> datetime:
    if isinstance(val, datetime):
        return val
    if isinstance(val, str) and val:
        try:
            return datetime.fromisoformat(val.replace("Z", "+00:00"))
        except Exception:
            pass
    return datetime.now(timezone.utc)


def init_db_and_migrate() -> None:
    """Create all SQLAlchemy tables and import any existing legacy JSON records."""
    Base.metadata.create_all(bind=engine)

    db = SessionLocal()
    try:
        # 0. Ensure default demo workspace exists
        if db.query(Workspace).filter(Workspace.id == DEFAULT_WORKSPACE_ID).first() is None:
            db.add(
                Workspace(
                    id=DEFAULT_WORKSPACE_ID,
                    name="Demo Workspace",
                    plan_tier="Starter",
                )
            )
            db.commit()

        # 1. Migrate datasets_meta.json + notebook cells
        if db.query(DatasetRecord).count() == 0 and LEGACY_DATASETS_META.exists():
            try:
                reg = json.loads(LEGACY_DATASETS_META.read_text(encoding="utf-8"))
                active_id = reg.get("active_dataset_id", "sample_business_data")
                for d in reg.get("datasets", []):
                    ds = DatasetRecord(
                        id=d["id"],
                        workspace_id=DEFAULT_WORKSPACE_ID,
                        name=d.get("name", d.get("filename", d["id"])),
                        filename=d.get("filename", d.get("name", d["id"])),
                        file_path=d.get("file_path", ""),
                        row_count=int(d.get("row_count", 0)),
                        col_count=int(d.get("column_count", 0)),
                        schema_json="[]",
                        is_sample=bool(d.get("is_sample", False)),
                        is_active=(d["id"] == active_id),
                        created_at=_parse_dt(d.get("created_at")),
                    )
                    db.add(ds)
                    for pos, c in enumerate(d.get("notebook_cells", [])):
                        cell = NotebookCell(
                            id=c.get("id") or f"cell_{pos}",
                            dataset_id=d["id"],
                            workspace_id=DEFAULT_WORKSPACE_ID,
                            position_order=pos,
                            title=c.get("title") or c.get("question", ""),
                            question=c.get("question", ""),
                            sql_query=c.get("sql", ""),
                            chart_config_json=json.dumps(c.get("chart", {"type": "bar"})),
                            data_json=json.dumps(c.get("data", {})),
                            executive_summary_json=json.dumps(c.get("insight", {})),
                            user_note=c.get("note", ""),
                            is_pinned=bool(c.get("pinned", False)),
                            is_verified=bool(c.get("verified", False)),
                            provider_used=c.get("provider_used", "local_fallback"),
                            mode=c.get("mode", "cloud"),
                            attempts=int(c.get("attempts", 1)),
                            execution_ms=float(c.get("data", {}).get("execution_ms", 0.0)),
                            llm_latency_ms=float(c.get("llm_latency_ms", 0.0)),
                            created_at=_parse_dt(c.get("created_at")),
                        )
                        db.add(cell)
                db.commit()
            except Exception:
                db.rollback()

        # 2. Migrate glossary.json
        if db.query(GlossaryRule).count() == 0 and LEGACY_GLOSSARY.exists():
            try:
                items = json.loads(LEGACY_GLOSSARY.read_text(encoding="utf-8"))
                if isinstance(items, list):
                    for t in items:
                        req_cols = extract_required_columns(
                            t.get("sql_expression", ""), t.get("formula", "")
                        )
                        db.add(
                            GlossaryRule(
                                id=t["id"],
                                workspace_id=DEFAULT_WORKSPACE_ID,
                                metric_name=t["term"],
                                plain_formula=t["formula"],
                                sql_expression=t.get("sql_expression", t["formula"]),
                                description=t.get("description", ""),
                                required_columns_json=json.dumps(req_cols),
                                is_active=bool(t.get("active", True)),
                            )
                        )
                    db.commit()
            except Exception:
                db.rollback()

        # 3. Migrate verified_queries.json
        if db.query(VerifiedQuery).count() == 0 and LEGACY_VERIFIED.exists():
            try:
                items = json.loads(LEGACY_VERIFIED.read_text(encoding="utf-8"))
                if isinstance(items, list):
                    for v in items:
                        db.add(
                            VerifiedQuery(
                                id=v["id"],
                                workspace_id=DEFAULT_WORKSPACE_ID,
                                schema_hash=v["schema_hash"],
                                normalized_question=v["normalized_question"],
                                question=v.get("question", v["normalized_question"]),
                                sql_query=v["sql_query"],
                                chart_config_json=json.dumps(v.get("chart_config", {})),
                                executive_summary_json=json.dumps(v.get("executive_summary", {})),
                                hit_count=int(v.get("hit_count", 0)),
                                created_at=_parse_dt(v.get("verified_at")),
                            )
                        )
                    db.commit()
            except Exception:
                db.rollback()
    finally:
        db.close()
