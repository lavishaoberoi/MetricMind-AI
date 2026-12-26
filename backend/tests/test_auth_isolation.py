"""Multi-Tenant Auth & Workspace Isolation tests for MetricMind."""

from __future__ import annotations

import sys
import uuid
from pathlib import Path

from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from main import app


def test_multi_tenant_workspace_isolation_and_auth():
    client = TestClient(app)
    suffix = str(uuid.uuid4())[:6]

    # 1. Register Workspace A and Workspace B
    reg_a = client.post(
        "/api/auth/register",
        json={
            "email": f"alice_{suffix}@alpha.io",
            "password": "password123",
            "full_name": "Alice Alpha",
            "workspace_name": "Alpha Corp",
        },
    )
    assert reg_a.status_code == 200, reg_a.text
    token_a = reg_a.json()["access_token"]
    headers_a = {"Authorization": f"Bearer {token_a}"}

    reg_b = client.post(
        "/api/auth/register",
        json={
            "email": f"bob_{suffix}@beta.io",
            "password": "password123",
            "full_name": "Bob Beta",
            "workspace_name": "Beta Inc",
        },
    )
    assert reg_b.status_code == 200, reg_b.text
    token_b = reg_b.json()["access_token"]
    headers_b = {"Authorization": f"Bearer {token_b}"}

    # 2. Workspace A uploads a private dataset, runs a query, and adds a custom glossary rule
    csv_a = b"account,revenue,refunds\nAcme,5000,200\nGlobex,7000,300\n"
    up_a = client.post(
        "/api/upload",
        files={"file": ("alpha_secret.csv", csv_a, "text/csv")},
        headers=headers_a,
    )
    assert up_a.status_code == 200, up_a.text
    ds_a_id = up_a.json()["dataset_id"]

    q_a = client.post(
        "/api/query",
        json={"question": "Show total revenue by account"},
        headers=headers_a,
    )
    assert q_a.status_code == 200, q_a.text
    cell_a_id = q_a.json()["id"]

    g_a = client.post(
        "/api/glossary",
        json={"term": f"AlphaMetric_{suffix}", "formula": "Revenue - Refunds"},
        headers=headers_a,
    )
    assert g_a.status_code == 200, g_a.text

    # 3. Verify Workspace B CANNOT see or mutate Workspace A's dataset, cells, or glossary
    ds_list_b = client.get("/api/datasets", headers=headers_b).json()["datasets"]
    assert all(d["id"] != ds_a_id for d in ds_list_b)

    assert client.get(f"/api/datasets/{ds_a_id}", headers=headers_b).status_code == 404
    assert client.post(f"/api/datasets/{ds_a_id}/activate", headers=headers_b).status_code == 404
    assert (
        client.patch(
            f"/api/datasets/{ds_a_id}", json={"name": "hijacked"}, headers=headers_b
        ).status_code
        == 404
    )
    assert client.delete(f"/api/datasets/{ds_a_id}", headers=headers_b).status_code == 400
    assert (
        client.patch(
            f"/api/datasets/{ds_a_id}/notebook/cells/{cell_a_id}",
            json={"title": "hijacked"},
            headers=headers_b,
        ).status_code
        == 404
    )

    glossary_b = client.get("/api/glossary", headers=headers_b).json()
    assert all(g["term"] != f"AlphaMetric_{suffix}" for g in glossary_b)

    # 4. Login and Demo endpoints work cleanly
    login_a = client.post(
        "/api/auth/login",
        json={"email": f"alice_{suffix}@alpha.io", "password": "password123"},
    )
    assert login_a.status_code == 200
    assert login_a.json()["workspace"]["name"] == "Alpha Corp"

    demo = client.post("/api/auth/demo")
    assert demo.status_code == 200
    assert demo.json()["workspace"]["id"] == "default_workspace"
    assert demo.json()["is_demo"] is True

    # Cleanup Workspace A's uploaded dataset
    assert client.delete(f"/api/datasets/{ds_a_id}", headers=headers_a).status_code == 200
