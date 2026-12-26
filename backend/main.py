"""FastAPI entrypoint for MetricMind Business Intelligence Assistant."""

from __future__ import annotations

import os
import time
from collections import defaultdict, deque
from typing import Any

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, Header, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel

from anomaly_engine import investigate_anomaly_root_cause
from auth import (
    get_current_workspace,
    get_session_profile,
    issue_demo_session,
    login_user,
    register_user_and_workspace,
)
from dataset_library import (
    delete_dataset,
    delete_notebook_cell,
    export_dataset_report_markdown,
    get_dataset_entry,
    get_notebook_cells,
    list_datasets,
    rename_dataset,
    reorder_notebook_cells,
    restore_notebook_cell,
    save_notebook_cell,
    update_notebook_cell,
)
from db_engine import db_engine
from glossary_store import (
    add_glossary_term,
    delete_glossary_term,
    get_active_glossary_terms,
    list_glossary_terms,
    toggle_glossary_term,
)
from llm_router import build_executive_insight, generate_sql_plan, resolve_ai_config
from powerbi_service import (
    build_anomaly_tagged_dataframe,
    generate_dax_measures,
    generate_powerbi_push_script,
)
from privacy_guard import privacy_guard
from verified_store import find_verified_match, list_verified_queries, save_verified_query

load_dotenv()

app = FastAPI(title="MetricMind BI API", version="1.0.0")

MAX_UPLOAD_BYTES = 50 * 1024 * 1024  # 50 MB strict upload cap
_RATE_LIMIT_WINDOWS: dict[tuple[str, str], deque[float]] = defaultdict(deque)
_RATE_LIMITS = {
    "/api/query": (60, 60.0),   # 60 requests per 60s
    "/api/upload": (20, 60.0),  # 20 uploads per 60s
}


@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next):
    path = request.url.path
    if path in _RATE_LIMITS and request.method == "POST":
        max_reqs, window_sec = _RATE_LIMITS[path]
        client_ip = request.client.host if request.client else "unknown"
        key = (client_ip, path)
        now = time.monotonic()
        bucket = _RATE_LIMIT_WINDOWS[key]
        while bucket and now - bucket[0] > window_sec:
            bucket.popleft()
        if len(bucket) >= max_reqs:
            return JSONResponse(
                status_code=429,
                content={"detail": f"Rate limit exceeded for {path}. Please try again shortly."},
            )
        bucket.append(now)
    return await call_next(request)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ConversationTurn(BaseModel):
    question: str
    sql: str


class QueryRequest(BaseModel):
    question: str
    ai_mode: str = "cloud"  # "cloud" | "byok" | "ollama"
    ai_provider: str = "auto"  # "auto" | "gemini" | "openai" | "ollama"
    ollama_url: str | None = None
    ollama_model: str | None = None
    conversation_history: list[ConversationTurn] = []


class GlossaryTermRequest(BaseModel):
    term: str
    formula: str
    description: str = ""
    sql_expression: str = ""


class VerifyQueryRequest(BaseModel):
    question: str
    sql: str
    chart: dict[str, Any]
    insight: dict[str, str]


class InvestigateRequest(BaseModel):
    metric: str
    date: str


class RenameDatasetRequest(BaseModel):
    name: str


class UpdateCellRequest(BaseModel):
    title: str | None = None
    note: str | None = None
    pinned: bool | None = None
    verified: bool | None = None


class ReorderCellsRequest(BaseModel):
    cell_ids: list[str]


class RestoreCellRequest(BaseModel):
    cell: dict[str, Any]
    index: int = 0


class RegisterRequest(BaseModel):
    email: str
    password: str
    full_name: str = ""
    workspace_name: str = ""


class LoginRequest(BaseModel):
    email: str
    password: str


# --- Multi-Tenant Auth Endpoints ---

@app.post("/api/auth/register")
def auth_register(req: RegisterRequest) -> dict[str, Any]:
    return register_user_and_workspace(
        email=req.email,
        password=req.password,
        full_name=req.full_name,
        workspace_name=req.workspace_name,
    )


@app.post("/api/auth/login")
def auth_login(req: LoginRequest) -> dict[str, Any]:
    return login_user(email=req.email, password=req.password)


@app.post("/api/auth/demo")
def auth_demo() -> dict[str, Any]:
    return issue_demo_session()


@app.get("/api/auth/me")
def auth_me(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    return get_session_profile(authorization)


@app.get("/api/health")
def health_check() -> dict[str, Any]:
    return {
        "status": "ok",
        "dataset": db_engine.dataset_name,
        "rows": len(db_engine.df),
        "zero_row_exposure": True,
        "cloud_keys_configured": {
            "gemini": bool(os.getenv("GEMINI_API_KEY", "").strip()),
            "openai": bool(os.getenv("OPENAI_API_KEY", "").strip()),
        },
    }


@app.get("/api/eda")
def get_eda(workspace_id: str = Depends(get_current_workspace)) -> dict[str, Any]:
    db_engine.ensure_workspace_active(workspace_id)
    eda = dict(db_engine.get_cached_eda())
    eda["dataset_id"] = db_engine.dataset_id
    return eda


@app.post("/api/upload")
async def upload_dataset(
    file: UploadFile = File(...),
    workspace_id: str = Depends(get_current_workspace),
) -> dict[str, Any]:
    if not file.filename:
        raise HTTPException(status_code=400, detail="Missing filename.")
    content = await file.read()
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail="File exceeds maximum allowed size of 50 MB.",
        )
    try:
        db_engine.load_uploaded_file(file.filename, content, workspace_id=workspace_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to parse file: {exc}") from exc

    eda = dict(db_engine.get_cached_eda())
    eda["dataset_id"] = db_engine.dataset_id
    return eda


@app.post("/api/reset-sample")
def reset_sample_data(workspace_id: str = Depends(get_current_workspace)) -> dict[str, Any]:
    db_engine.load_sample_data(workspace_id=workspace_id)
    eda = dict(db_engine.get_cached_eda())
    eda["dataset_id"] = db_engine.dataset_id
    return eda


# --- Multi-Dataset Library & Per-Dataset Notebook Persistence ---

@app.get("/api/datasets")
def get_datasets(workspace_id: str = Depends(get_current_workspace)) -> dict[str, Any]:
    return list_datasets(workspace_id=workspace_id)


@app.get("/api/datasets/{dataset_id}")
def get_dataset_detail(
    dataset_id: str,
    workspace_id: str = Depends(get_current_workspace),
) -> dict[str, Any]:
    entry = get_dataset_entry(dataset_id, workspace_id=workspace_id)
    if not entry:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    db_engine.ensure_workspace_active(workspace_id)
    if db_engine.dataset_id == dataset_id:
        eda = dict(db_engine.get_cached_eda())
        eda["dataset_id"] = dataset_id
        return {"dataset": entry, "eda": eda}
    return {"dataset": entry}


@app.post("/api/datasets/{dataset_id}/activate")
def activate_saved_dataset(
    dataset_id: str,
    workspace_id: str = Depends(get_current_workspace),
) -> dict[str, Any]:
    try:
        db_engine.activate_dataset(dataset_id, workspace_id=workspace_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    eda = dict(db_engine.get_cached_eda())
    eda["dataset_id"] = db_engine.dataset_id
    return {
        "dataset_id": db_engine.dataset_id,
        "eda": eda,
        "cells": get_notebook_cells(db_engine.dataset_id, workspace_id=workspace_id),
    }


@app.patch("/api/datasets/{dataset_id}")
def rename_saved_dataset(
    dataset_id: str,
    req: RenameDatasetRequest,
    workspace_id: str = Depends(get_current_workspace),
) -> dict[str, Any]:
    updated = rename_dataset(dataset_id, req.name, workspace_id=workspace_id)
    if not updated:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    if db_engine.dataset_id == dataset_id and db_engine.workspace_id == workspace_id:
        db_engine.dataset_name = updated["name"]
    return updated


@app.delete("/api/datasets/{dataset_id}")
def remove_saved_dataset(
    dataset_id: str,
    workspace_id: str = Depends(get_current_workspace),
) -> dict[str, Any]:
    deleted = delete_dataset(dataset_id, workspace_id=workspace_id)
    if not deleted:
        raise HTTPException(status_code=400, detail="Cannot delete sample dataset or dataset not found.")
    if db_engine.dataset_id == dataset_id and db_engine.workspace_id == workspace_id:
        db_engine.load_sample_data(workspace_id=workspace_id)
    return {"deleted": True, "active_dataset_id": db_engine.dataset_id}


@app.get("/api/datasets/{dataset_id}/notebook")
def get_dataset_notebook(
    dataset_id: str,
    workspace_id: str = Depends(get_current_workspace),
) -> list[dict[str, Any]]:
    return get_notebook_cells(dataset_id, workspace_id=workspace_id)


@app.patch("/api/datasets/{dataset_id}/notebook/cells/{cell_id}")
def patch_notebook_cell(
    dataset_id: str,
    cell_id: str,
    req: UpdateCellRequest,
    workspace_id: str = Depends(get_current_workspace),
) -> dict[str, Any]:
    updated = update_notebook_cell(
        dataset_id, cell_id, req.model_dump(exclude_none=True), workspace_id=workspace_id
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Notebook cell not found.")
    return updated


@app.delete("/api/datasets/{dataset_id}/notebook/cells/{cell_id}")
def remove_notebook_cell(
    dataset_id: str,
    cell_id: str,
    workspace_id: str = Depends(get_current_workspace),
) -> dict[str, bool]:
    if not delete_notebook_cell(dataset_id, cell_id, workspace_id=workspace_id):
        raise HTTPException(status_code=404, detail="Notebook cell not found.")
    return {"deleted": True}


@app.put("/api/datasets/{dataset_id}/notebook/reorder")
def reorder_cells_endpoint(
    dataset_id: str,
    req: ReorderCellsRequest,
    workspace_id: str = Depends(get_current_workspace),
) -> list[dict[str, Any]]:
    return reorder_notebook_cells(dataset_id, req.cell_ids, workspace_id=workspace_id)


@app.post("/api/datasets/{dataset_id}/notebook/cells/restore")
def restore_cell_endpoint(
    dataset_id: str,
    req: RestoreCellRequest,
    workspace_id: str = Depends(get_current_workspace),
) -> dict[str, Any]:
    try:
        return restore_notebook_cell(
            dataset_id, req.cell, index=req.index, workspace_id=workspace_id
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/datasets/{dataset_id}/export")
def export_dataset_report(
    dataset_id: str,
    format: str = "md",
    workspace_id: str = Depends(get_current_workspace),
) -> Response:
    entry = get_dataset_entry(dataset_id, workspace_id=workspace_id)
    if not entry:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    if format.lower() == "json":
        import json
        return Response(
            content=json.dumps(entry, indent=2),
            media_type="application/json",
            headers={"Content-Disposition": f'attachment; filename="{dataset_id}_report.json"'},
        )
    md = export_dataset_report_markdown(dataset_id, workspace_id=workspace_id)
    return Response(
        content=md.encode("utf-8"),
        media_type="text/markdown",
        headers={"Content-Disposition": f'attachment; filename="{dataset_id}_report.md"'},
    )


@app.get("/api/privacy/last-payload")
def get_last_privacy_payload() -> dict[str, Any]:
    return privacy_guard.get_last_payload()


@app.post("/api/query")
def run_nl_query(
    req: QueryRequest,
    x_custom_api_key: str | None = Header(default=None, alias="X-Custom-API-Key"),
    x_custom_provider: str | None = Header(default=None, alias="X-Custom-Provider"),
    workspace_id: str = Depends(get_current_workspace),
) -> dict[str, Any]:
    if not req.question.strip():
        raise HTTPException(status_code=400, detail="Question cannot be empty.")

    db_engine.ensure_workspace_active(workspace_id)
    config = resolve_ai_config(
        mode=req.ai_mode,
        provider=x_custom_provider or req.ai_provider,
        custom_api_key=x_custom_api_key,
        ollama_url=req.ollama_url,
        ollama_model=req.ollama_model,
    )

    # 1. Check Verified Query Cache first (<5ms, 0ms LLM latency)
    verified_hit = find_verified_match(
        req.question, schema_hash=db_engine.dataset_hash, workspace_id=workspace_id
    )
    if verified_hit and not req.conversation_history:
        exec_result = db_engine.execute_query(verified_hit["sql_query"])
        saved_cell = save_notebook_cell(
            db_engine.dataset_id,
            {
                "question": req.question,
                "sql": exec_result["sql"],
                "attempts": 0,
                "correction_log": [],
                "provider_used": "verified_cache",
                "mode": config.mode,
                "verified": True,
                "llm_latency_ms": 0,
                "chart": verified_hit.get("chart_config", {"type": "bar"}),
                "data": exec_result,
                "insight": verified_hit.get("executive_summary", {}),
            },
            workspace_id=workspace_id,
        )
        return saved_cell

    active_cols = [str(c) for c in db_engine.df.columns]
    active_glossary = get_active_glossary_terms(
        active_columns=active_cols, workspace_id=workspace_id
    )
    history_dicts = [t.model_dump() for t in req.conversation_history[-3:]]

    nl_bucket = db_engine._nl_cache.setdefault(db_engine.dataset_hash, {})
    glossary_sig = ",".join(str(t.get("id")) for t in active_glossary)
    history_sig = "|".join(t["sql"] for t in history_dicts)
    nl_key = (req.question.strip().lower(), config.mode, f"{config.provider}:{glossary_sig}:{history_sig}")

    if nl_key in nl_bucket and not x_custom_api_key:
        privacy_guard.prepare_llm_payload(
            df=db_engine.df,
            user_question=req.question,
            provider=config.provider,
            mode=config.mode,
        )
        cached_resp = dict(nl_bucket[nl_key])
        saved_cell = save_notebook_cell(
            db_engine.dataset_id, cached_resp, workspace_id=workspace_id
        )
        return saved_cell

    error_history: list[str] = []
    last_plan: dict[str, Any] = {}
    exec_result: dict[str, Any] | None = None
    llm_start = time.perf_counter()

    # 3-attempt SQL generation & self-correction loop
    for attempt in range(1, 4):
        try:
            plan = generate_sql_plan(
                df=db_engine.df,
                question=req.question,
                config=config,
                error_history=error_history if error_history else None,
                glossary_terms=active_glossary,
                conversation_history=history_dicts,
            )
            last_plan = plan
            exec_result = db_engine.execute_query(plan["sql"])
            break
        except Exception as exc:
            error_history.append(f"Attempt {attempt}: {exc}")
            if attempt == 3:
                raise HTTPException(
                    status_code=400,
                    detail={
                        "message": "Query failed after 3 self-correction attempts.",
                        "errors": error_history,
                    },
                ) from exc

    llm_latency_ms = round((time.perf_counter() - llm_start) * 1000, 1)
    assert exec_result is not None
    insight = build_executive_insight(
        question=req.question,
        sql=exec_result["sql"],
        rows=exec_result["rows"],
        columns=exec_result["columns"],
        config=config,
        df=db_engine.df,
    )

    response_payload = {
        "question": req.question,
        "sql": exec_result["sql"],
        "attempts": len(error_history) + 1,
        "correction_log": error_history,
        "provider_used": last_plan.get("provider_used", config.provider),
        "mode": config.mode,
        "verified": False,
        "llm_latency_ms": llm_latency_ms,
        "chart": {
            "type": last_plan.get("chart_type", "bar"),
            "x_col": last_plan.get("x_col"),
            "y_col": last_plan.get("y_col"),
            "z_col": last_plan.get("z_col"),
            "label_col": last_plan.get("label_col"),
        },
        "data": exec_result,
        "insight": insight,
    }
    if not x_custom_api_key:
        nl_bucket[nl_key] = response_payload
    saved_cell = save_notebook_cell(
        db_engine.dataset_id, response_payload, workspace_id=workspace_id
    )
    return saved_cell


@app.get("/api/anomalies")
def get_anomalies(
    metric: str = "revenue",
    z_threshold: float = 2.5,
    workspace_id: str = Depends(get_current_workspace),
) -> dict[str, Any]:
    db_engine.ensure_workspace_active(workspace_id)
    try:
        return db_engine.get_cached_anomalies(metric=metric, z_threshold=z_threshold)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/anomalies/investigate")
def investigate_anomaly(
    req: InvestigateRequest,
    workspace_id: str = Depends(get_current_workspace),
) -> dict[str, Any]:
    db_engine.ensure_workspace_active(workspace_id)
    return investigate_anomaly_root_cause(db_engine.df, metric=req.metric, date_value=req.date)


# --- Business Glossary (Semantic Layer) ---

@app.get("/api/glossary")
def get_glossary(workspace_id: str = Depends(get_current_workspace)) -> list[dict[str, Any]]:
    db_engine.ensure_workspace_active(workspace_id)
    active_cols = [str(c) for c in db_engine.df.columns]
    return list_glossary_terms(active_columns=active_cols, workspace_id=workspace_id)


@app.post("/api/glossary")
def create_glossary_term(
    req: GlossaryTermRequest,
    workspace_id: str = Depends(get_current_workspace),
) -> dict[str, Any]:
    if not req.term.strip() or not req.formula.strip():
        raise HTTPException(status_code=400, detail="Term and formula are required.")
    db_engine.ensure_workspace_active(workspace_id)
    active_cols = [str(c) for c in db_engine.df.columns]
    return add_glossary_term(
        term=req.term,
        formula=req.formula,
        description=req.description,
        sql_expression=req.sql_expression,
        active_columns=active_cols,
        workspace_id=workspace_id,
    )


@app.post("/api/glossary/{term_id}/toggle")
def toggle_glossary(
    term_id: str,
    workspace_id: str = Depends(get_current_workspace),
) -> dict[str, Any]:
    db_engine.ensure_workspace_active(workspace_id)
    active_cols = [str(c) for c in db_engine.df.columns]
    updated = toggle_glossary_term(
        term_id, active_columns=active_cols, workspace_id=workspace_id
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Glossary term not found.")
    return updated


@app.delete("/api/glossary/{term_id}")
def remove_glossary_term(
    term_id: str,
    workspace_id: str = Depends(get_current_workspace),
) -> dict[str, bool]:
    deleted = delete_glossary_term(term_id, workspace_id=workspace_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Glossary term not found.")
    return {"deleted": True}


# --- Verified Query Cache (Self-Learning Trust Layer) ---

@app.get("/api/verified-queries")
def get_verified_queries(
    workspace_id: str = Depends(get_current_workspace),
) -> list[dict[str, Any]]:
    return list_verified_queries(workspace_id=workspace_id)


@app.post("/api/verified-queries")
def verify_and_save_query(
    req: VerifyQueryRequest,
    workspace_id: str = Depends(get_current_workspace),
) -> dict[str, Any]:
    db_engine.ensure_workspace_active(workspace_id)
    return save_verified_query(
        question=req.question,
        schema_hash=db_engine.dataset_hash,
        sql_query=req.sql,
        chart_config=req.chart,
        executive_summary=req.insight,
        workspace_id=workspace_id,
    )


# --- Power BI Integration & Export Hub ---

@app.get("/api/powerbi/bundle")
def get_powerbi_bundle(
    workspace_id: str = Depends(get_current_workspace),
) -> dict[str, Any]:
    db_engine.ensure_workspace_active(workspace_id)
    eda = db_engine.get_cached_eda()
    primary_metric = eda["numeric_columns"][0] if eda.get("numeric_columns") else "revenue"
    anomalies = db_engine.get_cached_anomalies(primary_metric, 2.5)
    active_cols = [str(c) for c in db_engine.df.columns]
    glossary = get_active_glossary_terms(active_columns=active_cols, workspace_id=workspace_id)
    return {
        "dataset_name": db_engine.dataset_name,
        "row_count": len(db_engine.df),
        "push_script": generate_powerbi_push_script(db_engine.df, db_engine.dataset_name),
        "dax_measures": generate_dax_measures(glossary),
        "kpis": eda.get("kpis", []),
        "anomalies": anomalies.get("anomalies", [])[:5],
        "anomaly_metric": primary_metric,
    }


@app.get("/api/powerbi/export-csv")
def export_powerbi_csv(
    workspace_id: str = Depends(get_current_workspace),
) -> Response:
    db_engine.ensure_workspace_active(workspace_id)
    eda = db_engine.get_cached_eda()
    primary_metric = eda["numeric_columns"][0] if eda.get("numeric_columns") else "revenue"
    anomalies = db_engine.get_cached_anomalies(primary_metric, 2.5)
    tagged_df = build_anomaly_tagged_dataframe(db_engine.df, anomalies)
    csv_bytes = tagged_df.to_csv(index=False).encode("utf-8")
    return Response(
        content=csv_bytes,
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="metricmind_powerbi_export.csv"'},
    )
