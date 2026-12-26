"""JWT Authentication & Multi-Tenant Workspace Isolation for MetricMind."""

from __future__ import annotations

import os
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

import jwt
from fastapi import Header, HTTPException
from passlib.context import CryptContext

from database import SessionLocal
from migrate_json import init_db_and_migrate
from models import DEFAULT_WORKSPACE_ID, User, Workspace

JWT_SECRET = os.getenv("JWT_SECRET", "metricmind-dev-secret-change-in-prod")
JWT_ALGORITHM = "HS256"
JWT_EXPIRY_HOURS = 72

# Use pbkdf2_sha256 alongside bcrypt so passlib works reliably across all Python/bcrypt builds
pwd_context = CryptContext(schemes=["pbkdf2_sha256", "bcrypt"], deprecated="auto")


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        return pwd_context.verify(plain_password, hashed_password)
    except Exception:
        return False


def create_access_token(
    user_id: str,
    email: str,
    workspace_id: str,
    is_demo: bool = False,
) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id,
        "email": email,
        "workspace_id": workspace_id,
        "is_demo": is_demo,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=JWT_EXPIRY_HOURS)).timestamp()),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def decode_token(token: str) -> dict[str, Any]:
    return jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])


def get_current_workspace(
    authorization: str | None = Header(default=None),
) -> str:
    """FastAPI dependency extracting workspace_id from Bearer JWT (or default_workspace for demo)."""
    if not authorization:
        return DEFAULT_WORKSPACE_ID
    parts = authorization.strip().split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer" or not parts[1].strip():
        return DEFAULT_WORKSPACE_ID
    token = parts[1].strip()
    try:
        payload = decode_token(token)
        ws_id = str(payload.get("workspace_id") or "").strip()
        return ws_id or DEFAULT_WORKSPACE_ID
    except jwt.InvalidTokenError as exc:
        raise HTTPException(status_code=401, detail="Invalid or expired authentication token.") from exc


def register_user_and_workspace(
    email: str,
    password: str,
    full_name: str,
    workspace_name: str,
) -> dict[str, Any]:
    """Create a new User + isolated Workspace, seed sample data & glossary, return JWT."""
    from dataset_library import ensure_sample_registered
    from db_engine import db_engine
    from glossary_store import seed_defaults_for_workspace

    init_db_and_migrate()
    norm_email = email.strip().lower()
    if not norm_email or "@" not in norm_email:
        raise HTTPException(status_code=400, detail="Valid email address is required.")
    if len(password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters.")

    db = SessionLocal()
    try:
        if db.query(User).filter(User.email == norm_email).first() is not None:
            raise HTTPException(status_code=409, detail="An account with this email already exists.")

        ws_id = f"ws_{str(uuid.uuid4())[:8]}"
        user_id = f"usr_{str(uuid.uuid4())[:8]}"

        ws = Workspace(
            id=ws_id,
            name=workspace_name.strip() or f"{full_name.strip() or 'Team'}'s Workspace",
            plan_tier="Pro Trial",
        )
        user = User(
            id=user_id,
            email=norm_email,
            full_name=full_name.strip() or norm_email.split("@")[0],
            hashed_password=hash_password(password),
            workspace_id=ws_id,
        )
        db.add(ws)
        db.add(user)
        db.commit()
        db.refresh(ws)
        db.refresh(user)
    finally:
        db.close()

    # Seed isolated sample dataset & default business glossary rules for this workspace
    sample_df = db_engine.get_sample_dataframe()
    ensure_sample_registered(sample_df, workspace_id=ws_id)
    seed_defaults_for_workspace(ws_id)

    token = create_access_token(user_id=user.id, email=user.email, workspace_id=ws_id, is_demo=False)
    return {
        "access_token": token,
        "token_type": "bearer",
        "is_demo": False,
        "user": {"id": user.id, "email": user.email, "full_name": user.full_name},
        "workspace": {"id": ws.id, "name": ws.name, "plan_tier": ws.plan_tier},
    }


def login_user(email: str, password: str) -> dict[str, Any]:
    init_db_and_migrate()
    norm_email = email.strip().lower()
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == norm_email).first()
        if not user or not verify_password(password, user.hashed_password):
            raise HTTPException(status_code=401, detail="Invalid email or password.")
        ws = db.query(Workspace).filter(Workspace.id == user.workspace_id).first()
        ws_name = ws.name if ws else "Workspace"
        ws_tier = ws.plan_tier if ws else "Starter"
        token = create_access_token(
            user_id=user.id, email=user.email, workspace_id=user.workspace_id, is_demo=False
        )
        return {
            "access_token": token,
            "token_type": "bearer",
            "is_demo": False,
            "user": {"id": user.id, "email": user.email, "full_name": user.full_name},
            "workspace": {"id": user.workspace_id, "name": ws_name, "plan_tier": ws_tier},
        }
    finally:
        db.close()


def issue_demo_session() -> dict[str, Any]:
    init_db_and_migrate()
    db = SessionLocal()
    try:
        ws = db.query(Workspace).filter(Workspace.id == DEFAULT_WORKSPACE_ID).first()
        ws_name = ws.name if ws else "Demo Workspace"
        ws_tier = ws.plan_tier if ws else "Starter"
    finally:
        db.close()

    token = create_access_token(
        user_id="demo_user",
        email="demo@metricmind.ai",
        workspace_id=DEFAULT_WORKSPACE_ID,
        is_demo=True,
    )
    return {
        "access_token": token,
        "token_type": "bearer",
        "is_demo": True,
        "user": {"id": "demo_user", "email": "demo@metricmind.ai", "full_name": "Demo Analyst"},
        "workspace": {"id": DEFAULT_WORKSPACE_ID, "name": ws_name, "plan_tier": ws_tier},
    }


def get_session_profile(authorization: str | None) -> dict[str, Any]:
    ws_id = get_current_workspace(authorization)
    if ws_id == DEFAULT_WORKSPACE_ID and not authorization:
        return issue_demo_session()
    if authorization:
        parts = authorization.strip().split(" ", 1)
        if len(parts) == 2:
            try:
                payload = decode_token(parts[1].strip())
                if payload.get("is_demo"):
                    return issue_demo_session()
                db = SessionLocal()
                try:
                    user = db.query(User).filter(User.id == payload.get("sub")).first()
                    ws = db.query(Workspace).filter(Workspace.id == ws_id).first()
                    if user and ws:
                        return {
                            "access_token": parts[1].strip(),
                            "token_type": "bearer",
                            "is_demo": False,
                            "user": {"id": user.id, "email": user.email, "full_name": user.full_name},
                            "workspace": {"id": ws.id, "name": ws.name, "plan_tier": ws.plan_tier},
                        }
                finally:
                    db.close()
            except jwt.InvalidTokenError:
                pass
    return issue_demo_session()
