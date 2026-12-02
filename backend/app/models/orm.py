"""
CyberSahayak - SQLAlchemy ORM Models
Database table definitions for all three core domains.

Design choices:
  - UUIDs stored as VARCHAR(36) strings (portable, no dialect lock-in)
  - Complex nested Pydantic objects serialised to JSON columns
    → avoids over-normalisation while remaining queryable with Postgres JSON operators later
  - All timestamps stored with timezone=True (UTC)
"""
from __future__ import annotations

from uuid import uuid4

from sqlalchemy import (
    Column, DateTime, Float, ForeignKey,
    Integer, String, Text, JSON,
)

from app.core.database import Base


# ─────────────────────────────────────────────────────────────────────────────
# Users (Authentication)
# ─────────────────────────────────────────────────────────────────────────────
class UserORM(Base):
    __tablename__ = "users"

    id              = Column(String(36),  primary_key=True, default=lambda: str(uuid4()))
    username        = Column(String(50),  unique=True, index=True, nullable=False)
    hashed_password      = Column(String(255), nullable=False)
    is_active            = Column(Integer,     default=1)
    reset_otp            = Column(String(6),   nullable=True)
    reset_otp_expires_at = Column(DateTime(timezone=True), nullable=True)


# ─────────────────────────────────────────────────────────────────────────────
# Incidents
# ─────────────────────────────────────────────────────────────────────────────
class IncidentORM(Base):
    __tablename__ = "incidents"

    id               = Column(String(36),  primary_key=True, default=lambda: str(uuid4()))
    title            = Column(String(200), nullable=False)
    description      = Column(Text,        nullable=False)
    incident_type    = Column(String(50),  nullable=False)
    severity         = Column(String(20),  nullable=False)
    status           = Column(String(20),  nullable=False, default="open")
    reported_by      = Column(String(100), nullable=False)
    affected_systems = Column(JSON,        nullable=False, default=list)
    playbook_id      = Column(String(50),  nullable=True)
    created_at       = Column(DateTime(timezone=True), nullable=False)
    updated_at       = Column(DateTime(timezone=True), nullable=False)


# ─────────────────────────────────────────────────────────────────────────────
# Digital Forensics
# ─────────────────────────────────────────────────────────────────────────────
class ForensicArtifactORM(Base):
    """
    One row per analysed file.
    full_report stores the entire ForensicReport Pydantic model as JSON
    so the report endpoint can reconstruct it without extra joins.
    """
    __tablename__ = "forensic_artifacts"

    id          = Column(String(36),  primary_key=True)   # == ForensicReport.report_id
    filename    = Column(String(255), nullable=False)
    file_size   = Column(Integer,     nullable=False)
    sha256      = Column(String(64),  nullable=False, index=True)
    category    = Column(String(50),  nullable=False)
    risk_score  = Column(Float,       nullable=False)
    risk_flags  = Column(JSON,        nullable=False, default=list)
    full_report = Column(JSON,        nullable=False)      # serialised ForensicReport
    analysed_at = Column(DateTime(timezone=True), nullable=False)


class TimelineEventORM(Base):
    __tablename__ = "timeline_events"

    id             = Column(String(36),  primary_key=True, default=lambda: str(uuid4()))
    timestamp      = Column(DateTime(timezone=True), nullable=False, index=True)
    event_type     = Column(String(50),  nullable=False)
    description    = Column(String(500), nullable=False)
    artifact       = Column(String(255), nullable=True)
    event_metadata = Column("metadata", JSON, nullable=False, default=dict)


# ─────────────────────────────────────────────────────────────────────────────
# Reports
# ─────────────────────────────────────────────────────────────────────────────
class ReportORM(Base):
    """
    content stores the entire Report Pydantic model as JSON.
    incident_id is a soft FK (string) — no cascade needed at this stage.
    """
    __tablename__ = "reports"

    id           = Column(String(36),  primary_key=True)
    incident_id  = Column(String(36),  ForeignKey("incidents.id"), nullable=False, index=True)
    title        = Column(String(300), nullable=False)
    status       = Column(String(20),  nullable=False)
    content      = Column(JSON,        nullable=False)     # serialised Report
    generated_at = Column(DateTime(timezone=True), nullable=False)


# ─────────────────────────────────────────────────────────────────────────────
# Gamification (Spot the Scam)
# ─────────────────────────────────────────────────────────────────────────────
class GameProfileORM(Base):
    """
    Stores user progress, score, and badges for the Spot the Scam game.
    """
    __tablename__ = "game_profiles"

    user_id        = Column(String(36), ForeignKey("users.id"), primary_key=True)
    total_score    = Column(Integer, default=0, nullable=False, index=True)
    highest_round  = Column(Integer, default=1, nullable=False)
    current_streak = Column(Integer, default=0, nullable=False)
    last_played_at = Column(DateTime(timezone=True), nullable=True)
    badges         = Column(JSON, default=list, nullable=False)  # list of string badge IDs


# ─────────────────────────────────────────────────────────────────────────────
# User Threat Scan History
# ─────────────────────────────────────────────────────────────────────────────
class ScanRecordORM(Base):
    """
    Stores history of user threat scans (URLs, phishing SMS/text, file hashes).
    """
    __tablename__ = "scan_records"

    id         = Column(String(36),  primary_key=True, default=lambda: str(uuid4()))
    user_id    = Column(String(36),  ForeignKey("users.id"), nullable=True, index=True)
    scan_type  = Column(String(20),  nullable=False)  # "url", "message", "file_hash"
    target     = Column(String(500), nullable=False)  # url, snippet, or hash
    verdict    = Column(String(30),  nullable=False)  # "safe", "suspicious", "malicious"
    risk_score = Column(Float,       nullable=False, default=0.0)
    summary    = Column(Text,        nullable=True)
    flags      = Column(JSON,        nullable=False, default=list)
    created_at = Column(DateTime(timezone=True), nullable=False, index=True)


# ─────────────────────────────────────────────────────────────────────────────
# Community Scam Intelligence Registry (UPI / Phone / Domain)
# ─────────────────────────────────────────────────────────────────────────────
class ScamIndicatorORM(Base):
    """
    Crowdsourced reputation ledger for suspect UPI IDs, phone numbers, and domains.
    Automatically fed by incident reports and direct citizen submissions.
    """
    __tablename__ = "scam_indicators"

    id                  = Column(String(36),  primary_key=True, default=lambda: str(uuid4()))
    indicator_type      = Column(String(20),  nullable=False, index=True)  # "upi", "phone", "domain"
    value               = Column(String(255), nullable=False, unique=True, index=True)
    scam_category       = Column(String(100), nullable=False)
    report_count        = Column(Integer,     nullable=False, default=1)
    total_reported_loss = Column(Float,       nullable=False, default=0.0)
    risk_level          = Column(String(20),  nullable=False, default="suspicious")  # suspicious, high, critical
    last_note           = Column(Text,        nullable=True)
    reporters           = Column(JSON,        nullable=False, default=list)
    first_seen          = Column(DateTime(timezone=True), nullable=False)
    last_seen           = Column(DateTime(timezone=True), nullable=False, index=True)

