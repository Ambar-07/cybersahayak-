"""
CyberSahayak - Incident Response Models
Pydantic schemas for incident lifecycle management.
"""
from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum
from uuid import UUID, uuid4

from pydantic import BaseModel, Field


# ── Enums ─────────────────────────────────────────────────────────────────────

class IncidentType(str, Enum):
    PHISHING           = "phishing"
    MALWARE            = "malware"
    RANSOMWARE         = "ransomware"
    DATA_BREACH        = "data_breach"
    UNAUTHORISED_ACCESS = "unauthorised_access"
    DDOS               = "ddos"
    INSIDER_THREAT     = "insider_threat"
    SOCIAL_ENGINEERING = "social_engineering"
    UNKNOWN            = "unknown"


class Severity(str, Enum):
    CRITICAL = "critical"
    HIGH     = "high"
    MEDIUM   = "medium"
    LOW      = "low"
    INFO     = "info"


class IncidentStatus(str, Enum):
    OPEN        = "open"
    IN_PROGRESS = "in_progress"
    CONTAINED   = "contained"
    RESOLVED    = "resolved"
    CLOSED      = "closed"


# ── Incident payload ──────────────────────────────────────────────────────────

class IncidentCreateRequest(BaseModel):
    title: str = Field(..., min_length=5, max_length=200)
    description: str = Field(..., min_length=10)
    incident_type: IncidentType = IncidentType.UNKNOWN
    reported_by: str = Field(..., min_length=2, max_length=100)
    affected_systems: list[str] = Field(default_factory=list)


class IncidentResponse(BaseModel):
    id: UUID
    title: str
    description: str
    incident_type: IncidentType
    severity: Severity
    status: IncidentStatus
    reported_by: str
    affected_systems: list[str]
    created_at: datetime
    updated_at: datetime
    playbook_id: str | None


class IncidentUpdateRequest(BaseModel):
    status: IncidentStatus | None = None
    severity: Severity | None = None
    affected_systems: list[str] | None = None


class IncidentListResponse(BaseModel):
    total: int
    incidents: list[IncidentResponse]


# ── Playbook schemas ──────────────────────────────────────────────────────────

class PlaybookStep(BaseModel):
    step: int
    action: str
    responsible: str       # e.g. "SOC Analyst", "IR Lead", "System Admin"
    tools: list[str]
    notes: str = ""


class PlaybookResponse(BaseModel):
    id: str
    incident_type: IncidentType
    name: str
    description: str
    estimated_duration: str
    steps: list[PlaybookStep]


# ── Triage schemas ────────────────────────────────────────────────────────────

class TriageRequest(BaseModel):
    description: str = Field(..., min_length=10)
    incident_type: IncidentType = IncidentType.UNKNOWN


class TriageResponse(BaseModel):
    suggested_severity: Severity
    suggested_type: IncidentType
    confidence: float          # 0.0 – 1.0
    reasoning: list[str]
