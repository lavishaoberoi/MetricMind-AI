"""Persistent Multi-Dataset Library & Per-Dataset Notebook Store for MetricMind."""

from __future__ import annotations

import json
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import pandas as pd

BASE_DIR = Path(__file__).resolve().parent
DATASETS_STORE_DIR = BASE_DIR / "datasets_store"
DATASETS_META_PATH = BASE_DIR / "datasets_meta.json"
SAMPLE_DATASET_ID = "sample_business_data"


def _slugify(name: str) -> str:
    stem = Path(name).stem.lower()
    slug = re.sub(r"[^a-z0-9]+", "_", stem).strip("_")
    return slug[:32] or "dataset"


def _load_registry(meta_path: Path = DATASETS_META_PATH) -> dict[str, Any]:
    if not meta_path.exists():
        return {"active_dataset_id": SAMPLE_DATASET_ID, "datasets": []}
    try:
        data = json.loads(meta_path.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get("datasets"), list):
            return data
    except Exception:
        pass
    return {"active_dataset_id": SAMPLE_DATASET_ID, "datasets": []}


def _save_registry(registry: dict[str, Any], meta_path: Path = DATASETS_META_PATH) -> None:
    meta_path.parent.mkdir(parents=True, exist_ok=True)
    meta_path.write_text(json.dumps(registry, indent=2), encoding="utf-8")


def ensure_sample_registered(
    df: pd.DataFrame,
    meta_path: Path = DATASETS_META_PATH,
    store_dir: Path = DATASETS_STORE_DIR,
) -> dict[str, Any]:
    """Ensure sample_business_data.csv is registered in datasets_meta.json."""
    store_dir.mkdir(parents=True, exist_ok=True)
    registry = _load_registry(meta_path)
    existing = next((d for d in registry["datasets"] if d["id"] == SAMPLE_DATASET_ID), None)
    if existing is None:
        existing = {
            "id": SAMPLE_DATASET_ID,
            "name": "sample_business_data.csv",
            "filename": "sample_business_data.csv",
            "file_path": "",
            "row_count": int(len(df)),
            "column_count": int(len(df.columns)),
            "created_at": datetime.now(timezone.utc).isoformat(),
            "is_sample": True,
            "notebook_cells": [],
        }
        registry["datasets"].insert(0, existing)
        if not registry.get("active_dataset_id"):
            registry["active_dataset_id"] = SAMPLE_DATASET_ID
        _save_registry(registry, meta_path)
    return existing


def register_uploaded_dataset(
    df: pd.DataFrame,
    filename: str,
    meta_path: Path = DATASETS_META_PATH,
    store_dir: Path = DATASETS_STORE_DIR,
) -> dict[str, Any]:
    """Persist an uploaded DataFrame to datasets_store/ and register it."""
    store_dir.mkdir(parents=True, exist_ok=True)
    registry = _load_registry(meta_path)

    dataset_id = f"{_slugify(filename)}_{str(uuid.uuid4())[:6]}"
    stored_file = store_dir / f"{dataset_id}.csv"
    df.to_csv(stored_file, index=False)

    entry = {
        "id": dataset_id,
        "name": Path(filename).name,
        "filename": Path(filename).name,
        "file_path": str(stored_file),
        "row_count": int(len(df)),
        "column_count": int(len(df.columns)),
        "created_at": datetime.now(timezone.utc).isoformat(),
        "is_sample": False,
        "notebook_cells": [],
    }
    registry["datasets"].append(entry)
    registry["active_dataset_id"] = dataset_id
    _save_registry(registry, meta_path)
    return entry


def list_datasets(meta_path: Path = DATASETS_META_PATH) -> dict[str, Any]:
    registry = _load_registry(meta_path)
    summaries = []
    for d in registry["datasets"]:
        cells = d.get("notebook_cells", [])
        pinned_cells = [c for c in cells if c.get("pinned")]
        summaries.append(
            {
                "id": d["id"],
                "name": d["name"],
                "filename": d["filename"],
                "row_count": d["row_count"],
                "column_count": d["column_count"],
                "created_at": d["created_at"],
                "is_sample": bool(d.get("is_sample", False)),
                "cell_count": len(cells),
                "pinned_count": len(pinned_cells),
                "pinned_titles": [
                    {"id": c.get("id", ""), "title": c.get("title") or c.get("question", "")}
                    for c in pinned_cells[:4]
                ],
            }
        )
    return {
        "active_dataset_id": registry.get("active_dataset_id", SAMPLE_DATASET_ID),
        "datasets": summaries,
    }


def get_dataset_entry(dataset_id: str, meta_path: Path = DATASETS_META_PATH) -> dict[str, Any] | None:
    registry = _load_registry(meta_path)
    return next((d for d in registry["datasets"] if d["id"] == dataset_id), None)


def set_active_dataset_id(dataset_id: str, meta_path: Path = DATASETS_META_PATH) -> None:
    registry = _load_registry(meta_path)
    registry["active_dataset_id"] = dataset_id
    _save_registry(registry, meta_path)


def rename_dataset(dataset_id: str, new_name: str, meta_path: Path = DATASETS_META_PATH) -> dict[str, Any] | None:
    registry = _load_registry(meta_path)
    for d in registry["datasets"]:
        if d["id"] == dataset_id:
            d["name"] = new_name.strip() or d["name"]
            _save_registry(registry, meta_path)
            return d
    return None


def delete_dataset(dataset_id: str, meta_path: Path = DATASETS_META_PATH) -> bool:
    if dataset_id == SAMPLE_DATASET_ID:
        return False
    registry = _load_registry(meta_path)
    target = next((d for d in registry["datasets"] if d["id"] == dataset_id), None)
    if not target:
        return False
    file_path = target.get("file_path")
    if file_path:
        p = Path(file_path)
        if p.exists():
            p.unlink(missing_ok=True)
    registry["datasets"] = [d for d in registry["datasets"] if d["id"] != dataset_id]
    if registry.get("active_dataset_id") == dataset_id:
        registry["active_dataset_id"] = SAMPLE_DATASET_ID
    _save_registry(registry, meta_path)
    return True


def get_notebook_cells(dataset_id: str, meta_path: Path = DATASETS_META_PATH) -> list[dict[str, Any]]:
    entry = get_dataset_entry(dataset_id, meta_path)
    return list(entry.get("notebook_cells", [])) if entry else []


def save_notebook_cell(
    dataset_id: str,
    cell: dict[str, Any],
    meta_path: Path = DATASETS_META_PATH,
) -> dict[str, Any]:
    registry = _load_registry(meta_path)
    for d in registry["datasets"]:
        if d["id"] == dataset_id:
            cells = d.setdefault("notebook_cells", [])
            saved = {
                "id": cell.get("id") or str(uuid.uuid4())[:8],
                "title": cell.get("title") or cell.get("question", "Analysis"),
                "note": cell.get("note", ""),
                "pinned": bool(cell.get("pinned", False)),
                "question": cell.get("question", ""),
                "sql": cell.get("sql", ""),
                "attempts": cell.get("attempts", 1),
                "correction_log": cell.get("correction_log", []),
                "provider_used": cell.get("provider_used", "local_fallback"),
                "mode": cell.get("mode", "cloud"),
                "verified": bool(cell.get("verified", False)),
                "llm_latency_ms": cell.get("llm_latency_ms", 0),
                "chart": cell.get("chart", {"type": "bar"}),
                "data": cell.get("data", {}),
                "insight": cell.get("insight", {}),
                "created_at": cell.get("created_at") or datetime.now(timezone.utc).isoformat(),
            }
            cells.insert(0, saved)
            # Keep last 50 cells per dataset
            d["notebook_cells"] = cells[:50]
            _save_registry(registry, meta_path)
            return saved
    raise ValueError(f"Dataset '{dataset_id}' not found.")


def update_notebook_cell(
    dataset_id: str,
    cell_id: str,
    updates: dict[str, Any],
    meta_path: Path = DATASETS_META_PATH,
) -> dict[str, Any] | None:
    registry = _load_registry(meta_path)
    for d in registry["datasets"]:
        if d["id"] == dataset_id:
            for cell in d.get("notebook_cells", []):
                if cell.get("id") == cell_id:
                    for field in ("title", "note", "pinned", "verified"):
                        if field in updates and updates[field] is not None:
                            cell[field] = updates[field]
                    _save_registry(registry, meta_path)
                    return cell
    return None


def delete_notebook_cell(
    dataset_id: str, cell_id: str, meta_path: Path = DATASETS_META_PATH
) -> bool:
    registry = _load_registry(meta_path)
    for d in registry["datasets"]:
        if d["id"] == dataset_id:
            before = len(d.get("notebook_cells", []))
            d["notebook_cells"] = [c for c in d.get("notebook_cells", []) if c.get("id") != cell_id]
            if len(d["notebook_cells"]) < before:
                _save_registry(registry, meta_path)
                return True
    return False


def reorder_notebook_cells(
    dataset_id: str, cell_ids: list[str], meta_path: Path = DATASETS_META_PATH
) -> list[dict[str, Any]]:
    """Persist a custom cell ordering for a dataset's notebook."""
    registry = _load_registry(meta_path)
    for d in registry["datasets"]:
        if d["id"] == dataset_id:
            existing = {c.get("id"): c for c in d.get("notebook_cells", [])}
            ordered = [existing[cid] for cid in cell_ids if cid in existing]
            # Append any cells not in cell_ids at the end
            seen = set(cell_ids)
            for c in d.get("notebook_cells", []):
                if c.get("id") not in seen:
                    ordered.append(c)
            d["notebook_cells"] = ordered
            _save_registry(registry, meta_path)
            return ordered
    return []


def restore_notebook_cell(
    dataset_id: str,
    cell: dict[str, Any],
    index: int = 0,
    meta_path: Path = DATASETS_META_PATH,
) -> dict[str, Any]:
    """Restore a previously deleted notebook cell at a given index."""
    registry = _load_registry(meta_path)
    for d in registry["datasets"]:
        if d["id"] == dataset_id:
            cells = d.setdefault("notebook_cells", [])
            if any(c.get("id") == cell.get("id") for c in cells):
                return cell
            insert_at = max(0, min(index, len(cells)))
            cells.insert(insert_at, cell)
            _save_registry(registry, meta_path)
            return cell
    raise ValueError(f"Dataset '{dataset_id}' not found.")


def export_dataset_report_markdown(dataset_id: str, meta_path: Path = DATASETS_META_PATH) -> str:
    entry = get_dataset_entry(dataset_id, meta_path)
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
