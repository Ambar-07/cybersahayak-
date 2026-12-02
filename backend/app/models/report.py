"""
CyberSahayak - Report Models
Pydantic schemas for consolidated incident reporting.
"""
from __future__ import annotations

from datetime import datetime
from enum import Enum
from uuid import UUID

from pydantic import BaseModel, Field


# ── Enums ─────────────────────────────────────────────────────────────────────

class ReportStatus(str, Enum):
    DRAFT     = "draft"
    FINAL     = "final"
    ARCHIVED  = "archived"


class ReportFormat(str, Enum):
    JSON     = "json"
    MARKDOWN = "markdown"


class ComplianceStatus(str, Enum):
    COMPLIANT     = "compliant"
    NON_COMPLIANT = "non_compliant"
    PENDING       = "pending"
    NOT_APPLICABLE = "not_applicable"


# ── Sub-sections ──────────────────────────────────────────────────────────────

class ExecutiveSummary(BaseModel):
    title:               str
    incident_type:       str
    severity:            str
    status:              str
    reported_by:         str
    affected_systems:    list[str]
    duration_open:       str           # human-readable e.g. "2h 15m"
    key_findings:        list[str]
    immediate_actions:   list[str]


class ThreatSection(BaseModel):
    total_iocs:       int
    malicious_urls:   list[str]
    phishing_texts:   list[str]
    malicious_hashes: list[str]
    combined_risk:    float            # 0.0 – 1.0


class ForensicsSection(BaseModel):
    total_artifacts:    int
    artifacts_analysed: list[dict]     # summary per artifact
    suspicious_files:   list[str]
    timeline_events:    list[dict]
    iocs_extracted:     dict           # urls, ips, registry_keys, keywords


class PlaybookSection(BaseModel):
    playbook_id:   str
    playbook_name: str
    steps_total:   int
    steps:         list[dict]


class CertInCompliance(BaseModel):
    """
    CERT-In Directions 2022 (India) compliance checklist.
    Mandatory for organisations operating in India.
    """
    reporting_within_6h:        ComplianceStatus
    logs_retained_180_days:     ComplianceStatus
    ict_infrastructure_synced:  ComplianceStatus
    poc_registered:             ComplianceStatus
    notes:                      list[str]


class RecommendationItem(BaseModel):
    priority:    str          # "immediate" | "short_term" | "long_term"
    action:      str
    responsible: str
    rationale:   str


# ── Full report ───────────────────────────────────────────────────────────────

class ReportGenerateRequest(BaseModel):
    incident_id:  UUID
    title:        str | None = None    # auto-generated if omitted
    include_forensics: bool = True
    status:       ReportStatus = ReportStatus.DRAFT


class Report(BaseModel):
    report_id:     UUID
    incident_id:   UUID
    title:         str
    status:        ReportStatus
    generated_at:  datetime
    generated_by:  str = "CyberSahayak Automated Reporting Engine v0.1"

    executive_summary: ExecutiveSummary
    threat_section:    ThreatSection
    forensics_section: ForensicsSection
    playbook_section:  PlaybookSection
    recommendations:   list[RecommendationItem]
    cert_in_compliance: CertInCompliance


class ReportSummary(BaseModel):
    id:           UUID | None = None
    report_id:    UUID
    incident_id:  UUID
    title:        str
    severity:     str
    status:       ReportStatus
    generated_at: datetime


class ReportListResponse(BaseModel):
    total:   int
    reports: list[ReportSummary]
