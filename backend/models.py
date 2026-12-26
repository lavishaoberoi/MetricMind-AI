"""SQLAlchemy ORM models for MetricMind SaaS persistence."""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from database import Base

DEFAULT_WORKSPACE_ID = "default_workspace"


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Workspace(Base):
    __tablename__ = "workspaces"

    id = Column(String(64), primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    plan_tier = Column(String(64), default="Starter", nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)


class User(Base):
    __tablename__ = "users"

    id = Column(String(64), primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    full_name = Column(String(255), nullable=False)
    hashed_password = Column(String(255), nullable=False)
    workspace_id = Column(
        String(64), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)


class DatasetRecord(Base):
    __tablename__ = "datasets"

    id = Column(String(128), primary_key=True, index=True)
    workspace_id = Column(String(64), default=DEFAULT_WORKSPACE_ID, index=True, nullable=False)
    name = Column(String(255), nullable=False)
    filename = Column(String(255), nullable=False)
    file_path = Column(Text, default="", nullable=False)
    row_count = Column(Integer, default=0, nullable=False)
    col_count = Column(Integer, default=0, nullable=False)
    schema_json = Column(Text, default="[]", nullable=False)
    is_sample = Column(Boolean, default=False, nullable=False)
    is_active = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    cells = relationship(
        "NotebookCell",
        back_populates="dataset",
        cascade="all, delete-orphan",
        order_by="NotebookCell.position_order",
    )


class NotebookCell(Base):
    __tablename__ = "notebook_cells"

    id = Column(String(64), primary_key=True, index=True)
    dataset_id = Column(
        String(128), ForeignKey("datasets.id", ondelete="CASCADE"), index=True, nullable=False
    )
    workspace_id = Column(String(64), default=DEFAULT_WORKSPACE_ID, index=True, nullable=False)
    position_order = Column(Integer, default=0, nullable=False)
    title = Column(Text, default="", nullable=False)
    question = Column(Text, nullable=False)
    sql_query = Column(Text, nullable=False)
    chart_config_json = Column(Text, default="{}", nullable=False)
    data_json = Column(Text, default="{}", nullable=False)
    executive_summary_json = Column(Text, default="{}", nullable=False)
    user_note = Column(Text, default="", nullable=False)
    is_pinned = Column(Boolean, default=False, nullable=False)
    is_verified = Column(Boolean, default=False, nullable=False)
    provider_used = Column(String(64), default="local_fallback", nullable=False)
    mode = Column(String(32), default="cloud", nullable=False)
    attempts = Column(Integer, default=1, nullable=False)
    execution_ms = Column(Float, default=0.0, nullable=False)
    llm_latency_ms = Column(Float, default=0.0, nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    dataset = relationship("DatasetRecord", back_populates="cells")


class GlossaryRule(Base):
    __tablename__ = "glossary_rules"

    id = Column(String(64), primary_key=True, index=True)
    workspace_id = Column(String(64), default=DEFAULT_WORKSPACE_ID, index=True, nullable=False)
    metric_name = Column(String(255), nullable=False)
    plain_formula = Column(Text, nullable=False)
    sql_expression = Column(Text, nullable=False)
    description = Column(Text, default="", nullable=False)
    required_columns_json = Column(Text, default="[]", nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)


class VerifiedQuery(Base):
    __tablename__ = "verified_queries"

    id = Column(String(64), primary_key=True, index=True)
    workspace_id = Column(String(64), default=DEFAULT_WORKSPACE_ID, index=True, nullable=False)
    schema_hash = Column(String(64), index=True, nullable=False)
    normalized_question = Column(Text, index=True, nullable=False)
    question = Column(Text, nullable=False)
    sql_query = Column(Text, nullable=False)
    chart_config_json = Column(Text, default="{}", nullable=False)
    executive_summary_json = Column(Text, default="{}", nullable=False)
    hit_count = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
