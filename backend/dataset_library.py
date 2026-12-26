"""Persistent Multi-Dataset Library & Per-Dataset Notebook Store backed by SQLAlchemy."""

from __future__ import annotations

import json
import re
import uuid
from pathlib import Path
from typing import Any

import pandas as pd

from database import SessionLocal
from migrate_json import init_db_and_migrate
from models import DEFAULT_WORKSPACE_ID, DatasetRecord, NotebookCell

BASE_DIR = Path(__file__).resolve().parent
DATASETS_STORE_DIR = BASE_DIR / "datasets_store"
SAMPLE_DATASET_ID = "sample_business_data"


def sample_id_for_workspace(workspace_id: str) -> str:
    return SAMPLE_DATASET_ID if workspace_id == DEFAULT_WORKSPACE_ID else f"sample_{workspace_id}"


def _slugify(name: str) -> str:
    stem = Path(name).stem.lower()
    slug = re.sub(r"[^a-z0-9]+", "_", stem).strip("_")
    return slug[:32] or "dataset"


def _cell_to_dict(cell: NotebookCell) -> dict[str, Any]:
    return {
        "id": cell.id,
        "dataset_id": cell.dataset_id,
        "workspace_id": cell.workspace_id,
        "title": cell.title or cell.question,
        "note": cell.user_note,
        "pinned": bool(cell.is_pinned),
        "verified": bool(cell.is_verified),
        "question": cell.question,
        "sql": cell.sql_query,
        "attempts": int(cell.attempts),
        "correction_log": [],
        "provider_used": cell.provider_used,
        "mode": cell.mode,
        "llm_latency_ms": float(cell.llm_latency_ms),
        "chart": json.loads(cell.chart_config_json or '{"type": "bar"}'),
        "data": json.loads(cell.data_json or "{}"),
        "insight": json.loads(cell.executive_summary_json or "{}"),
        "created_at": cell.created_at.isoformat() if cell.created_at else None,
    }


def _dataset_to_dict(ds: DatasetRecord, include_cells: bool = False) -> dict[str, Any]:
    cells = ds.cells or []
    pinned_cells = [c for c in cells if c.is_pinned]
    out: dict[str, Any] = {
        "id": ds.id,
        "workspace_id": ds.workspace_id,
        "name": ds.name,
        "filename": ds.filename,
        "file_path": ds.file_path,
        "row_count": int(ds.row_count),
        "column_count": int(ds.col_count),
        "schema_json": json.loads(ds.schema_json or "[]"),
        "created_at": ds.created_at.isoformat() if ds.created_at else None,
        "is_sample": bool(ds.is_sample),
        "cell_count": len(cells),
        "pinned_count": len(pinned_cells),
        "pinned_titles": [
            {"id": c.id, "title": c.title or c.question}
            for c in pinned_cells[:4]
        ],
    }
    if include_cells:
        out["notebook_cells"] = [_cell_to_dict(c) for c in cells]
    return out


def ensure_sample_registered(
    df: pd.DataFrame, workspace_id: str = DEFAULT_WORKSPACE_ID
) -> dict[str, Any]:
    """Ensure sample_business_data.csv is registered for the given workspace."""
    init_db_and_migrate()
    DATASETS_STORE_DIR.mkdir(parents=True, exist_ok=True)
    sid = sample_id_for_workspace(workspace_id)
    db = SessionLocal()
    try:
        existing = (
            db.query(DatasetRecord)
            .filter(DatasetRecord.id == sid, DatasetRecord.workspace_id == workspace_id)
            .first()
        )
        if existing is None:
            schema_cols = [{"name": str(c), "dtype": str(df[c].dtype)} for c in df.columns]
            any_active = (
                db.query(DatasetRecord)
                .filter(DatasetRecord.workspace_id == workspace_id, DatasetRecord.is_active.is_(True))
                .first()
            )
            existing = DatasetRecord(
                id=sid,
                workspace_id=workspace_id,
                name="sample_business_data.csv",
                filename="sample_business_data.csv",
                file_path="",
                row_count=int(len(df)),
                col_count=int(len(df.columns)),
                schema_json=json.dumps(schema_cols),
                is_sample=True,
                is_active=(any_active is None),
            )
            db.add(existing)
            db.commit()
            db.refresh(existing)
        return _dataset_to_dict(existing)
    finally:
        db.close()


def register_uploaded_dataset(
    df: pd.DataFrame, filename: str, workspace_id: str = DEFAULT_WORKSPACE_ID
) -> dict[str, Any]:
    """Persist an uploaded DataFrame to datasets_store/ and register in SQLAlchemy."""
    init_db_and_migrate()
    DATASETS_STORE_DIR.mkdir(parents=True, exist_ok=True)
    dataset_id = f"{_slugify(filename)}_{str(uuid.uuid4())[:6]}"
    stored_file = DATASETS_STORE_DIR / f"{dataset_id}.csv"
    df.to_csv(stored_file, index=False)

    schema_cols = [{"name": str(c), "dtype": str(df[c].dtype)} for c in df.columns]
    db = SessionLocal()
    try:
        db.query(DatasetRecord).filter(DatasetRecord.workspace_id == workspace_id).update(
            {"is_active": False}
        )
        record = DatasetRecord(
            id=dataset_id,
            workspace_id=workspace_id,
            name=Path(filename).name,
            filename=Path(filename).name,
            file_path=str(stored_file),
            row_count=int(len(df)),
            col_count=int(len(df.columns)),
            schema_json=json.dumps(schema_cols),
            is_sample=False,
            is_active=True,
        )
        db.add(record)
        db.commit()
        db.refresh(record)
        return _dataset_to_dict(record)
    finally:
        db.close()


def list_datasets(workspace_id: str = DEFAULT_WORKSPACE_ID) -> dict[str, Any]:
    init_db_and_migrate()
    db = SessionLocal()
    try:
        records = (
            db.query(DatasetRecord)
            .filter(DatasetRecord.workspace_id == workspace_id)
            .order_by(DatasetRecord.is_sample.desc(), DatasetRecord.created_at.asc())
            .all()
        )
        sid = sample_id_for_workspace(workspace_id)
        active = next((r.id for r in records if r.is_active), sid)
        return {
            "active_dataset_id": active,
            "datasets": [_dataset_to_dict(r) for r in records],
        }
    finally:
        db.close()


def get_dataset_entry(
    dataset_id: str, workspace_id: str = DEFAULT_WORKSPACE_ID
) -> dict[str, Any] | None:
    init_db_and_migrate()
    db = SessionLocal()
    try:
        rec = (
            db.query(DatasetRecord)
            .filter(DatasetRecord.id == dataset_id, DatasetRecord.workspace_id == workspace_id)
            .first()
        )
        return _dataset_to_dict(rec, include_cells=True) if rec else None
    finally:
        db.close()


def set_active_dataset_id(dataset_id: str, workspace_id: str = DEFAULT_WORKSPACE_ID) -> None:
    init_db_and_migrate()
    db = SessionLocal()
    try:
        db.query(DatasetRecord).filter(DatasetRecord.workspace_id == workspace_id).update(
            {"is_active": False}
        )
        rec = (
            db.query(DatasetRecord)
            .filter(DatasetRecord.id == dataset_id, DatasetRecord.workspace_id == workspace_id)
            .first()
        )
        if rec:
            rec.is_active = True
        db.commit()
    finally:
        db.close()


def rename_dataset(
    dataset_id: str, new_name: str, workspace_id: str = DEFAULT_WORKSPACE_ID
) -> dict[str, Any] | None:
    init_db_and_migrate()
    db = SessionLocal()
    try:
        rec = (
            db.query(DatasetRecord)
            .filter(DatasetRecord.id == dataset_id, DatasetRecord.workspace_id == workspace_id)
            .first()
        )
        if not rec:
            return None
        rec.name = new_name.strip() or rec.name
        db.commit()
        db.refresh(rec)
        return _dataset_to_dict(rec)
    finally:
        db.close()


def delete_dataset(dataset_id: str, workspace_id: str = DEFAULT_WORKSPACE_ID) -> bool:
    init_db_and_migrate()
    db = SessionLocal()
    try:
        rec = (
            db.query(DatasetRecord)
            .filter(DatasetRecord.id == dataset_id, DatasetRecord.workspace_id == workspace_id)
            .first()
        )
        if not rec or rec.is_sample:
            return False
        if rec.file_path:
            Path(rec.file_path).unlink(missing_ok=True)
        was_active = bool(rec.is_active)
        db.delete(rec)
        if was_active:
            sid = sample_id_for_workspace(workspace_id)
            sample = (
                db.query(DatasetRecord)
                .filter(DatasetRecord.id == sid, DatasetRecord.workspace_id == workspace_id)
                .first()
            )
            if sample:
                sample.is_active = True
        db.commit()
        return True
    finally:
        db.close()


def get_notebook_cells(
    dataset_id: str, workspace_id: str = DEFAULT_WORKSPACE_ID
) -> list[dict[str, Any]]:
    init_db_and_migrate()
    db = SessionLocal()
    try:
        rows = (
            db.query(NotebookCell)
            .filter(
                NotebookCell.dataset_id == dataset_id,
                NotebookCell.workspace_id == workspace_id,
            )
            .order_by(NotebookCell.position_order.asc())
            .all()
        )
        return [_cell_to_dict(r) for r in rows]
    finally:
        db.close()


def save_notebook_cell(
    dataset_id: str, cell: dict[str, Any], workspace_id: str = DEFAULT_WORKSPACE_ID
) -> dict[str, Any]:
    init_db_and_migrate()
    db = SessionLocal()
    try:
        ds = (
            db.query(DatasetRecord)
            .filter(DatasetRecord.id == dataset_id, DatasetRecord.workspace_id == workspace_id)
            .first()
        )
        if not ds:
            raise ValueError(f"Dataset '{dataset_id}' not found in workspace.")

        existing = (
            db.query(NotebookCell)
            .filter(
                NotebookCell.dataset_id == dataset_id,
                NotebookCell.workspace_id == workspace_id,
            )
            .all()
        )
        for ec in existing:
            ec.position_order = int(ec.position_order) + 1

        new_cell = NotebookCell(
            id=cell.get("id") or str(uuid.uuid4())[:8],
            dataset_id=dataset_id,
            workspace_id=workspace_id,
            position_order=0,
            title=cell.get("title") or cell.get("question", "Analysis"),
            question=cell.get("question", ""),
            sql_query=cell.get("sql", ""),
            chart_config_json=json.dumps(cell.get("chart", {"type": "bar"})),
            data_json=json.dumps(cell.get("data", {})),
            executive_summary_json=json.dumps(cell.get("insight", {})),
            user_note=cell.get("note", ""),
            is_pinned=bool(cell.get("pinned", False)),
            is_verified=bool(cell.get("verified", False)),
            provider_used=cell.get("provider_used", "local_fallback"),
            mode=cell.get("mode", "cloud"),
            attempts=int(cell.get("attempts", 1)),
            execution_ms=float(cell.get("data", {}).get("execution_ms", 0.0)),
            llm_latency_ms=float(cell.get("llm_latency_ms", 0.0)),
        )
        db.add(new_cell)
        db.commit()
        db.refresh(new_cell)
        return _cell_to_dict(new_cell)
    finally:
        db.close()


def update_notebook_cell(
    dataset_id: str,
    cell_id: str,
    updates: dict[str, Any],
    workspace_id: str = DEFAULT_WORKSPACE_ID,
) -> dict[str, Any] | None:
    init_db_and_migrate()
    db = SessionLocal()
    try:
        cell = (
            db.query(NotebookCell)
            .filter(
                NotebookCell.dataset_id == dataset_id,
                NotebookCell.id == cell_id,
                NotebookCell.workspace_id == workspace_id,
            )
            .first()
        )
        if not cell:
            return None
        if "title" in updates and updates["title"] is not None:
            cell.title = str(updates["title"])
        if "note" in updates and updates["note"] is not None:
            cell.user_note = str(updates["note"])
        if "pinned" in updates and updates["pinned"] is not None:
            cell.is_pinned = bool(updates["pinned"])
        if "verified" in updates and updates["verified"] is not None:
            cell.is_verified = bool(updates["verified"])
        db.commit()
        db.refresh(cell)
        return _cell_to_dict(cell)
    finally:
        db.close()


def delete_notebook_cell(
    dataset_id: str, cell_id: str, workspace_id: str = DEFAULT_WORKSPACE_ID
) -> bool:
    init_db_and_migrate()
    db = SessionLocal()
    try:
        cell = (
            db.query(NotebookCell)
            .filter(
                NotebookCell.dataset_id == dataset_id,
                NotebookCell.id == cell_id,
                NotebookCell.workspace_id == workspace_id,
            )
            .first()
        )
        if not cell:
            return False
        db.delete(cell)
        db.commit()
        return True
    finally:
        db.close()


def reorder_notebook_cells(
    dataset_id: str, cell_ids: list[str], workspace_id: str = DEFAULT_WORKSPACE_ID
) -> list[dict[str, Any]]:
    init_db_and_migrate()
    db = SessionLocal()
    try:
        rows = (
            db.query(NotebookCell)
            .filter(
                NotebookCell.dataset_id == dataset_id,
                NotebookCell.workspace_id == workspace_id,
            )
            .all()
        )
        by_id = {r.id: r for r in rows}
        pos = 0
        for cid in cell_ids:
            if cid in by_id:
                by_id[cid].position_order = pos
                pos += 1
        seen = set(cell_ids)
        for r in rows:
            if r.id not in seen:
                r.position_order = pos
                pos += 1
        db.commit()
        ordered = (
            db.query(NotebookCell)
            .filter(
                NotebookCell.dataset_id == dataset_id,
                NotebookCell.workspace_id == workspace_id,
            )
            .order_by(NotebookCell.position_order.asc())
            .all()
        )
        return [_cell_to_dict(r) for r in ordered]
    finally:
        db.close()


def restore_notebook_cell(
    dataset_id: str,
    cell: dict[str, Any],
    index: int = 0,
    workspace_id: str = DEFAULT_WORKSPACE_ID,
) -> dict[str, Any]:
    init_db_and_migrate()
    db = SessionLocal()
    try:
        ds = (
            db.query(DatasetRecord)
            .filter(DatasetRecord.id == dataset_id, DatasetRecord.workspace_id == workspace_id)
            .first()
        )
        if not ds:
            raise ValueError(f"Dataset '{dataset_id}' not found in workspace.")

        existing = (
            db.query(NotebookCell)
            .filter(
                NotebookCell.dataset_id == dataset_id,
                NotebookCell.id == cell.get("id"),
                NotebookCell.workspace_id == workspace_id,
            )
            .first()
        )
        if existing:
            return _cell_to_dict(existing)

        rows = (
            db.query(NotebookCell)
            .filter(
                NotebookCell.dataset_id == dataset_id,
                NotebookCell.workspace_id == workspace_id,
            )
            .order_by(NotebookCell.position_order.asc())
            .all()
        )
        insert_at = max(0, min(index, len(rows)))
        for idx, r in enumerate(rows):
            r.position_order = idx + 1 if idx >= insert_at else idx

        restored = NotebookCell(
            id=cell.get("id") or str(uuid.uuid4())[:8],
            dataset_id=dataset_id,
            workspace_id=workspace_id,
            position_order=insert_at,
            title=cell.get("title") or cell.get("question", "Analysis"),
            question=cell.get("question", ""),
            sql_query=cell.get("sql", ""),
            chart_config_json=json.dumps(cell.get("chart", {"type": "bar"})),
            data_json=json.dumps(cell.get("data", {})),
            executive_summary_json=json.dumps(cell.get("insight", {})),
            user_note=cell.get("note", ""),
            is_pinned=bool(cell.get("pinned", False)),
            is_verified=bool(cell.get("verified", False)),
            provider_used=cell.get("provider_used", "local_fallback"),
            mode=cell.get("mode", "cloud"),
            attempts=int(cell.get("attempts", 1)),
            execution_ms=float(cell.get("data", {}).get("execution_ms", 0.0)),
            llm_latency_ms=float(cell.get("llm_latency_ms", 0.0)),
        )
        db.add(restored)
        db.commit()
        db.refresh(restored)
        return _cell_to_dict(restored)
    finally:
        db.close()


def export_dataset_report_markdown(
    dataset_id: str, workspace_id: str = DEFAULT_WORKSPACE_ID
) -> str:
    entry = get_dataset_entry(dataset_id, workspace_id=workspace_id)
    if not entry:
        return "# Dataset Report\n\nDataset not found."
    lines = [
        f"# MetricMind Analysis Report — {entry['name']}",
        "",
        f"- **Rows**: {entry['row_count']:,}",
        f"- **Columns**: {entry['column_count']}",
        f"- **Saved Cells**: {len(entry.get('notebook_cells', []))}",
        "",
        "---",
        "",
    ]
    for idx, cell in enumerate(entry.get("notebook_cells", []), 1):
        lines.append(f"## {idx}. {cell.get('title') or cell.get('question')}")
        if cell.get("pinned"):
            lines.append("**[Pinned Insight]**")
        if cell.get("note"):
            lines.append(f"> **Analyst Note:** {cell['note']}")
        insight = cell.get("insight", {})
        if insight:
            lines.append(f"- **Observation:** {insight.get('observation', '')}")
            lines.append(f"- **Root Cause Hypothesis:** {insight.get('root_cause_hypothesis', '')}")
            lines.append(f"- **Recommended Action:** {insight.get('recommended_action', '')}")
        lines.append("")
        lines.append("```sql")
        lines.append(cell.get("sql", ""))
        lines.append("```")
        lines.append("")
    return "\n".join(lines)
