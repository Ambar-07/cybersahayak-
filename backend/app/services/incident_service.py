"""
CyberSahayak - Incident Response Service  (DB-backed)
All in-memory dicts replaced with SQLAlchemy DB operations.
Triage engine and playbook definitions are unchanged.
"""
from __future__ import annotations

import logging
import re
from datetime import datetime, timezone
from uuid import UUID, uuid4

from sqlalchemy.orm import Session

from app.models.report import ReportGenerateRequest, ReportStatus
from app.services import report_service

from app.models.incident import (
    IncidentCreateRequest,
    IncidentResponse,
    IncidentStatus,
    IncidentType,
    IncidentUpdateRequest,
    PlaybookResponse,
    PlaybookStep,
    Severity,
    TriageRequest,
    TriageResponse,
)
from app.models.orm import IncidentORM

logger = logging.getLogger(__name__)


# ─────────────────────────────────────────────────────────────────────────────
# ORM ↔ Pydantic converter
# ─────────────────────────────────────────────────────────────────────────────

def _orm_to_pydantic(row: IncidentORM) -> IncidentResponse:
    return IncidentResponse(
        id=UUID(row.id),
        title=row.title,
        description=row.description,
        incident_type=IncidentType(row.incident_type),
        severity=Severity(row.severity),
        status=IncidentStatus(row.status),
        reported_by=row.reported_by,
        affected_systems=row.affected_systems or [],
        created_at=row.created_at,
        updated_at=row.updated_at,
        playbook_id=row.playbook_id,
    )


# ─────────────────────────────────────────────────────────────────────────────
# Triage engine  (unchanged from Step 3)
# ─────────────────────────────────────────────────────────────────────────────

_TRIAGE_RULES: list[tuple[str, float, Severity, IncidentType, str]] = [
    (r"\bransomware\b",          0.40, Severity.CRITICAL, IncidentType.RANSOMWARE,          "Ransomware keyword detected"),
    (r"\bencrypt(ed|ion)?\b",    0.20, Severity.HIGH,     IncidentType.RANSOMWARE,          "Encryption activity mentioned"),
    (r"\bransom\s+note\b",       0.40, Severity.CRITICAL, IncidentType.RANSOMWARE,          "Ransom note mentioned"),
    (r"\bbitcoin\b|\bcrypto\b",  0.15, Severity.HIGH,     IncidentType.RANSOMWARE,          "Cryptocurrency demand indicator"),
    (r"\bdata\s+breach\b",       0.35, Severity.CRITICAL, IncidentType.DATA_BREACH,         "Data breach keyword"),
    (r"\bleak(ed)?\b",           0.25, Severity.HIGH,     IncidentType.DATA_BREACH,         "Data leak language"),
    (r"\bexfiltrat(ed|ion)?\b",  0.35, Severity.CRITICAL, IncidentType.DATA_BREACH,         "Exfiltration activity mentioned"),
    (r"\bpersonal\s+data\b",     0.20, Severity.HIGH,     IncidentType.DATA_BREACH,         "Personal data exposure risk"),
    (r"\bPII\b|\bPHI\b",         0.30, Severity.CRITICAL, IncidentType.DATA_BREACH,         "PII/PHI exposure mentioned"),
    (r"\bmalware\b",             0.30, Severity.HIGH,     IncidentType.MALWARE,             "Malware keyword"),
    (r"\btrojan\b|\bvirus\b",    0.30, Severity.HIGH,     IncidentType.MALWARE,             "Trojan/virus indicator"),
    (r"\bkeylogger\b",           0.35, Severity.CRITICAL, IncidentType.MALWARE,             "Keylogger detected"),
    (r"\brootkit\b",             0.40, Severity.CRITICAL, IncidentType.MALWARE,             "Rootkit detected"),
    (r"\bspyware\b",             0.30, Severity.HIGH,     IncidentType.MALWARE,             "Spyware indicator"),
    (r"\bphish(ing)?\b",         0.25, Severity.MEDIUM,   IncidentType.PHISHING,            "Phishing keyword"),
    (r"\bspear.phish\b",         0.35, Severity.HIGH,     IncidentType.PHISHING,            "Spear-phishing (targeted) attack"),
    (r"\bcredential\s+harvest",  0.30, Severity.HIGH,     IncidentType.PHISHING,            "Credential harvesting"),
    (r"\bfake\s+(login|page|site|email)\b", 0.25, Severity.MEDIUM, IncidentType.PHISHING,  "Fake login/page/site"),
    (r"\bsuspicious\s+(email|link|message|sms)\b", 0.20, Severity.MEDIUM, IncidentType.PHISHING, "Suspicious email/link/message"),
    (r"\bOTP\b|\bone.time.pass", 0.20, Severity.MEDIUM,   IncidentType.PHISHING,            "OTP solicitation"),
    (r"\bpassword\b",            0.15, Severity.MEDIUM,   IncidentType.PHISHING,            "Password solicitation"),
    (r"\bclicked\b",             0.10, Severity.MEDIUM,   IncidentType.PHISHING,            "Users clicked link"),
    (r"\bDDoS\b|\bDoS\b",        0.30, Severity.HIGH,     IncidentType.DDOS,                "DDoS/DoS keyword"),
    (r"\btraffic\s+spike\b",     0.20, Severity.MEDIUM,   IncidentType.DDOS,                "Abnormal traffic spike"),
    (r"\bservice\s+unavailable", 0.25, Severity.HIGH,     IncidentType.DDOS,                "Service availability impact"),
    (r"\bunauthori[sz]ed\s+access\b", 0.30, Severity.HIGH, IncidentType.UNAUTHORISED_ACCESS,"Unauthorised access keyword"),
    (r"\bbrute.force\b",         0.30, Severity.HIGH,     IncidentType.UNAUTHORISED_ACCESS, "Brute-force attack"),
    (r"\bprivilege\s+escalat",   0.35, Severity.CRITICAL, IncidentType.UNAUTHORISED_ACCESS, "Privilege escalation"),
    (r"\blateral\s+movement\b",  0.35, Severity.CRITICAL, IncidentType.UNAUTHORISED_ACCESS, "Lateral movement detected"),
    (r"\binsider\s+threat\b",    0.35, Severity.CRITICAL, IncidentType.INSIDER_THREAT,      "Insider threat keyword"),
    (r"\bdisgruntled\b",         0.20, Severity.HIGH,     IncidentType.INSIDER_THREAT,      "Disgruntled employee signal"),
    (r"\bsocial\s+engineering\b",0.25, Severity.MEDIUM,   IncidentType.SOCIAL_ENGINEERING,  "Social engineering keyword"),
    (r"\bvishing\b|\bsmishing\b",0.25, Severity.MEDIUM,   IncidentType.SOCIAL_ENGINEERING,  "Vishing/smishing attack"),
    (r"\bcritical\s+system\b",   0.20, Severity.CRITICAL, IncidentType.UNKNOWN,             "Critical system affected"),
    (r"\bproduction\b",          0.10, Severity.HIGH,     IncidentType.UNKNOWN,             "Production environment affected"),
    (r"\bmultiple\s+user",       0.10, Severity.HIGH,     IncidentType.UNKNOWN,             "Multiple users impacted"),
]


def _triage(description: str, hint_type: IncidentType) -> tuple[Severity, IncidentType, float, list[str]]:
    severity_scores: dict[Severity, float]     = {s: 0.0 for s in Severity}
    type_scores:     dict[IncidentType, float] = {t: 0.0 for t in IncidentType}
    reasoning:       list[str]                 = []

    for pattern, weight, sev_hint, type_hint, label in _TRIAGE_RULES:
        if re.search(pattern, description, re.IGNORECASE):
            severity_scores[sev_hint] += weight
            if type_hint != IncidentType.UNKNOWN:
                type_scores[type_hint] += weight
            reasoning.append(label)

    if hint_type != IncidentType.UNKNOWN:
        type_scores[hint_type] += 0.50

    best_sev  = max(severity_scores, key=lambda s: severity_scores[s])
    best_type = max(type_scores,     key=lambda t: type_scores[t])

    if not reasoning:
        best_sev  = Severity.INFO
        best_type = hint_type if hint_type != IncidentType.UNKNOWN else IncidentType.UNKNOWN

    total      = sum(severity_scores.values())
    top        = severity_scores[best_sev]
    confidence = round(min(top / (total + 1e-9), 1.0), 3) if total else 0.0

    return best_sev, best_type, confidence, reasoning


# ─────────────────────────────────────────────────────────────────────────────
# Playbooks (unchanged from Step 3 — kept in memory, not in DB)
# ─────────────────────────────────────────────────────────────────────────────

_PLAYBOOKS: dict[IncidentType, PlaybookResponse] = {
    IncidentType.PHISHING: PlaybookResponse(
        id="PB-PHISH-001", incident_type=IncidentType.PHISHING,
        name="Phishing Incident Response Playbook",
        description="Step-by-step response for phishing attacks.",
        estimated_duration="2–4 hours",
        steps=[
            PlaybookStep(step=1, action="Isolate the phishing email/message",                           responsible="SOC Analyst",    tools=["Email gateway", "Mailbox search"]),
            PlaybookStep(step=2, action="Identify affected users who clicked or submitted credentials", responsible="SOC Analyst",    tools=["SIEM", "Email logs", "Proxy logs"]),
            PlaybookStep(step=3, action="Reset credentials for all affected users",                     responsible="IT Admin",       tools=["Active Directory / IdP"]),
            PlaybookStep(step=4, action="Block malicious URLs and sender domains",                      responsible="Network Sec",    tools=["Web proxy", "Email gateway", "Firewall"]),
            PlaybookStep(step=5, action="Scan endpoints of users who clicked for malware",              responsible="SOC Analyst",    tools=["EDR", "AV scanner"]),
            PlaybookStep(step=6, action="Notify affected users and conduct awareness briefing",         responsible="IR Lead",        tools=["Email", "Intranet"]),
            PlaybookStep(step=7, action="Document findings and update threat intelligence",             responsible="IR Lead",        tools=["Ticketing system", "TIP"]),
        ],
    ),
    IncidentType.RANSOMWARE: PlaybookResponse(
        id="PB-RANSOM-001", incident_type=IncidentType.RANSOMWARE,
        name="Ransomware Incident Response Playbook",
        description="Containment and recovery for ransomware infections.",
        estimated_duration="24–72 hours",
        steps=[
            PlaybookStep(step=1, action="IMMEDIATELY isolate infected hosts from the network",          responsible="SOC Analyst",    tools=["EDR kill-switch", "Network switch"]),
            PlaybookStep(step=2, action="Identify ransomware variant using extensions / ransom note",   responsible="Forensics",      tools=["ID Ransomware", "VirusTotal"]),
            PlaybookStep(step=3, action="Preserve forensic evidence (memory dump, disk image)",         responsible="Forensics",      tools=["Volatility", "FTK Imager"]),
            PlaybookStep(step=4, action="Identify patient zero and initial infection vector",            responsible="IR Lead",        tools=["SIEM", "EDR telemetry"]),
            PlaybookStep(step=5, action="Assess scope — identify all encrypted systems",                responsible="SOC Team",       tools=["Network scanner", "EDR"]),
            PlaybookStep(step=6, action="Restore systems from verified clean backups",                  responsible="IT Admin",       tools=["Backup solution", "DR runbooks"]),
            PlaybookStep(step=7, action="Patch vulnerability used for initial access",                  responsible="IT Admin",       tools=["Patch management"]),
            PlaybookStep(step=8, action="Report to CERT-In and regulatory bodies",                     responsible="IR Lead / Legal",tools=["CERT-In portal"]),
        ],
    ),
    IncidentType.DATA_BREACH: PlaybookResponse(
        id="PB-BREACH-001", incident_type=IncidentType.DATA_BREACH,
        name="Data Breach Incident Response Playbook",
        description="Response for confirmed or suspected data exfiltration.",
        estimated_duration="48–96 hours",
        steps=[
            PlaybookStep(step=1, action="Confirm and scope — identify what data was accessed",          responsible="IR Lead",        tools=["DLP logs", "SIEM"]),
            PlaybookStep(step=2, action="Contain — revoke compromised credentials/tokens",              responsible="IT Admin",       tools=["IdP", "API gateway"]),
            PlaybookStep(step=3, action="Preserve forensic evidence",                                   responsible="Forensics",      tools=["Log archival"]),
            PlaybookStep(step=4, action="Determine exfiltration path and close it",                    responsible="Network Sec",    tools=["Firewall", "DLP", "Proxy"]),
            PlaybookStep(step=5, action="Notify affected individuals per legal obligations",            responsible="Legal / DPO",    tools=["Notification templates"]),
            PlaybookStep(step=6, action="Report to CERT-In and relevant regulators",                   responsible="IR Lead / Legal",tools=["CERT-In portal"]),
            PlaybookStep(step=7, action="Post-incident review and control improvements",                responsible="CISO",           tools=["Gap analysis"]),
        ],
    ),
    IncidentType.MALWARE: PlaybookResponse(
        id="PB-MALWARE-001", incident_type=IncidentType.MALWARE,
        name="Malware Infection Response Playbook",
        description="Containment, eradication, and recovery for malware.",
        estimated_duration="4–12 hours",
        steps=[
            PlaybookStep(step=1, action="Isolate infected endpoint from network",                       responsible="SOC Analyst",    tools=["EDR", "Network switch"]),
            PlaybookStep(step=2, action="Identify malware sample — capture and hash",                   responsible="Forensics",      tools=["VirusTotal", "Cuckoo"]),
            PlaybookStep(step=3, action="Determine infection vector and timeline",                      responsible="SOC Analyst",    tools=["EDR telemetry", "SIEM"]),
            PlaybookStep(step=4, action="Search for lateral movement and additional infections",        responsible="SOC Team",       tools=["EDR", "Network IDS"]),
            PlaybookStep(step=5, action="Eradicate malware — reimage or clean endpoint",                responsible="IT Admin",       tools=["EDR", "OS reimaging"]),
            PlaybookStep(step=6, action="Restore from backup and validate integrity",                   responsible="IT Admin",       tools=["Backup solution"]),
            PlaybookStep(step=7, action="Add IOCs to detection rules",                                  responsible="SOC Analyst",    tools=["SIEM", "EDR policy"]),
        ],
    ),
    IncidentType.UNAUTHORISED_ACCESS: PlaybookResponse(
        id="PB-UNAUTH-001", incident_type=IncidentType.UNAUTHORISED_ACCESS,
        name="Unauthorised Access Response Playbook",
        description="Response for detected unauthorised system access.",
        estimated_duration="4–8 hours",
        steps=[
            PlaybookStep(step=1, action="Terminate active unauthorised sessions immediately",            responsible="IT Admin",       tools=["IdP", "Session manager"]),
            PlaybookStep(step=2, action="Revoke compromised credentials and issue new ones",            responsible="IT Admin",       tools=["Active Directory / IdP"]),
            PlaybookStep(step=3, action="Review access logs to determine scope and duration",           responsible="SOC Analyst",    tools=["SIEM", "Audit logs"]),
            PlaybookStep(step=4, action="Check for persistence mechanisms (backdoors)",                 responsible="Forensics",      tools=["EDR", "Log analysis"]),
            PlaybookStep(step=5, action="Patch exploited vulnerability",                                responsible="IT Admin",       tools=["Patch management"]),
            PlaybookStep(step=6, action="Harden access controls — enforce MFA, least privilege",       responsible="CISO",           tools=["IAM policy", "MFA solution"]),
        ],
    ),
    IncidentType.DDOS: PlaybookResponse(
        id="PB-DDOS-001", incident_type=IncidentType.DDOS,
        name="DDoS Attack Response Playbook",
        description="Mitigation steps for distributed denial-of-service attacks.",
        estimated_duration="1–6 hours",
        steps=[
            PlaybookStep(step=1, action="Confirm attack vs legitimate traffic spike",                   responsible="NOC / SOC",      tools=["NetFlow", "Traffic analyser"]),
            PlaybookStep(step=2, action="Enable DDoS mitigation service",                               responsible="Network Eng",    tools=["CDN", "DDoS scrubbing"]),
            PlaybookStep(step=3, action="Rate-limit or block source IPs and ASNs",                     responsible="Network Eng",    tools=["Firewall", "WAF"]),
            PlaybookStep(step=4, action="Scale infrastructure if cloud-based",                          responsible="DevOps",         tools=["Auto-scaling", "Load balancer"]),
            PlaybookStep(step=5, action="Notify upstream ISP for volumetric attacks",                   responsible="IR Lead",        tools=["ISP NOC contact"]),
            PlaybookStep(step=6, action="Monitor until attack subsides and restore normal operation",   responsible="NOC",            tools=["Monitoring dashboards"]),
        ],
    ),
}

_DEFAULT_PLAYBOOK = PlaybookResponse(
    id="PB-GEN-001", incident_type=IncidentType.UNKNOWN,
    name="General Incident Response Playbook",
    description="Generic 6-step playbook for incidents without a dedicated runbook.",
    estimated_duration="Varies",
    steps=[
        PlaybookStep(step=1, action="Detect and report the incident",          responsible="Any",       tools=["SIEM", "Ticketing"]),
        PlaybookStep(step=2, action="Assess and triage severity",              responsible="SOC",       tools=["CyberSahayak Triage"]),
        PlaybookStep(step=3, action="Contain — prevent further damage",        responsible="SOC",       tools=["Firewall", "EDR"]),
        PlaybookStep(step=4, action="Eradicate root cause",                    responsible="IR Lead",   tools=["Patch management"]),
        PlaybookStep(step=5, action="Recover affected systems",                responsible="IT Admin",  tools=["Backup", "DR runbook"]),
        PlaybookStep(step=6, action="Post-incident review and lessons learnt", responsible="CISO",      tools=["Report"]),
    ],
)


# ─────────────────────────────────────────────────────────────────────────────
# Public API  (all functions now accept db: Session)
# ─────────────────────────────────────────────────────────────────────────────

def create_incident(payload: IncidentCreateRequest, db: Session) -> IncidentResponse:
    severity, incident_type, _, _ = _triage(payload.description, payload.incident_type)
    if payload.incident_type != IncidentType.UNKNOWN:
        incident_type = payload.incident_type

    playbook = _PLAYBOOKS.get(incident_type, _DEFAULT_PLAYBOOK)
    now = datetime.now(timezone.utc)

    row = IncidentORM(
        id=str(uuid4()),
        title=payload.title,
        description=payload.description,
        incident_type=incident_type.value,
        severity=severity.value,
        status=IncidentStatus.OPEN.value,
        reported_by=payload.reported_by,
        affected_systems=payload.affected_systems,
        playbook_id=playbook.id,
        created_at=now,
        updated_at=now,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    logger.info("Incident persisted: id=%s type=%s severity=%s", row.id, incident_type, severity)
    try:
        from app.routes.scam_registry import ingest_from_incident_text
        ingest_from_incident_text(db, payload.description, payload.title, reporter_id=payload.reported_by)
    except Exception as exc:
        logger.warning("Scam registry auto-ingestion skipped: %s", exc)
    return _orm_to_pydantic(row)


def list_incidents(db: Session) -> list[IncidentResponse]:
    rows = db.query(IncidentORM).order_by(IncidentORM.created_at.desc()).all()
    return [_orm_to_pydantic(r) for r in rows]


def get_incident(incident_id: UUID, db: Session) -> IncidentResponse | None:
    row = db.query(IncidentORM).filter(IncidentORM.id == str(incident_id)).first()
    return _orm_to_pydantic(row) if row else None


def update_incident(incident_id: UUID, payload: IncidentUpdateRequest, db: Session) -> IncidentResponse | None:
    row = db.query(IncidentORM).filter(IncidentORM.id == str(incident_id)).first()
    if not row:
        return None
    update_data = payload.model_dump(exclude_none=True)
    for field, value in update_data.items():
        # Enums arrive as enum values; store their .value string
        setattr(row, field, value.value if hasattr(value, "value") else value)
    row.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(row)
    logger.info("Incident updated: id=%s status=%s", row.id, row.status)
    return _orm_to_pydantic(row)


def get_playbook(incident_type: IncidentType) -> PlaybookResponse:
    return _PLAYBOOKS.get(incident_type, _DEFAULT_PLAYBOOK)


def triage_incident(payload: TriageRequest) -> TriageResponse:
    severity, inc_type, confidence, reasoning = _triage(payload.description, payload.incident_type)
    return TriageResponse(
        suggested_severity=severity,
        suggested_type=inc_type,
        confidence=confidence,
        reasoning=reasoning,
    )


def export_nccrp_dossier(incident_id: UUID, db: Session) -> str | None:
    # Get the incident
    incident = get_incident(incident_id, db)
    if not incident:
        return None
        
    # Generate a report on the fly (it gets persisted)
    req = ReportGenerateRequest(
        incident_id=incident_id,
        title=f"NCCRP Auto-Generated Report - {incident.title}",
        status=ReportStatus.DRAFT
    )
    report = report_service.generate_report(req, db)
    return report_service._generate_nccrp_markdown(report, incident.description)
