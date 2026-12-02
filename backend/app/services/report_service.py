"""
CyberSahayak - Report Service  (DB-backed)
In-memory dict replaced with PostgreSQL via SQLAlchemy.
All generation, aggregation, and Markdown export logic is unchanged.
"""
from __future__ import annotations

import logging
import re
from datetime import datetime, timezone
from uuid import UUID, uuid4

from sqlalchemy.orm import Session
from app.models.orm import ForensicArtifactORM, ReportORM, IncidentORM

from app.models.incident import IncidentType, Severity
from app.models.orm import ForensicArtifactORM, ReportORM
from app.models.report import (
    CertInCompliance,
    ComplianceStatus,
    ExecutiveSummary,
    ForensicsSection,
    PlaybookSection,
    RecommendationItem,
    Report,
    ReportGenerateRequest,
    ReportStatus,
    ReportSummary,
    ThreatSection,
)
from app.services import forensics_service, incident_service

logger = logging.getLogger(__name__)


# ─────────────────────────────────────────────────────────────────────────────
# ORM ↔ Pydantic converter
# ─────────────────────────────────────────────────────────────────────────────

def _row_to_report(row: ReportORM) -> Report:
    return Report.model_validate(row.content)


# ─────────────────────────────────────────────────────────────────────────────
# Recommendation templates (unchanged)
# ─────────────────────────────────────────────────────────────────────────────

_RECOMMENDATIONS: dict[IncidentType, list[dict]] = {
    IncidentType.PHISHING: [
        {"priority": "immediate",  "action": "Reset credentials for all affected accounts",            "responsible": "IT Admin",      "rationale": "Prevent further account compromise."},
        {"priority": "immediate",  "action": "Block malicious sender domains and URLs at gateway",     "responsible": "Network Sec",   "rationale": "Stop ongoing phishing campaign."},
        {"priority": "short_term", "action": "Deploy anti-phishing filtering (DMARC/DKIM/SPF)",       "responsible": "IT Admin",      "rationale": "Prevent spoofed emails reaching users."},
        {"priority": "short_term", "action": "Conduct phishing awareness training for all staff",     "responsible": "HR / Security", "rationale": "Reduce susceptibility to social engineering."},
        {"priority": "long_term",  "action": "Implement hardware MFA across the organisation",        "responsible": "CISO",          "rationale": "Credential theft becomes ineffective with hardware tokens."},
    ],
    IncidentType.RANSOMWARE: [
        {"priority": "immediate",  "action": "Isolate all infected hosts from the network immediately","responsible": "SOC",           "rationale": "Prevent lateral spread."},
        {"priority": "immediate",  "action": "Do NOT pay the ransom — contact law enforcement",       "responsible": "IR Lead",       "rationale": "Payment does not guarantee recovery."},
        {"priority": "immediate",  "action": "Restore from the most recent verified clean backup",    "responsible": "IT Admin",      "rationale": "Fastest recovery path."},
        {"priority": "short_term", "action": "Patch the vulnerability used for initial access",       "responsible": "IT Admin",      "rationale": "Close the door used by the attacker."},
        {"priority": "short_term", "action": "Implement immutable, offline backups (3-2-1 rule)",    "responsible": "IT Admin",      "rationale": "Ransomware cannot encrypt offline copies."},
        {"priority": "long_term",  "action": "Deploy EDR solution across all endpoints",              "responsible": "CISO",          "rationale": "EDR provides early detection and kill-chain visibility."},
    ],
    IncidentType.DATA_BREACH: [
        {"priority": "immediate",  "action": "Revoke all compromised credentials and API tokens",     "responsible": "IT Admin",      "rationale": "Stop ongoing exfiltration."},
        {"priority": "immediate",  "action": "Notify CERT-In within 6 hours as mandated",            "responsible": "Legal",         "rationale": "Legal obligation under CERT-In Directions 2022."},
        {"priority": "immediate",  "action": "Notify affected individuals per PDPB/GDPR obligations","responsible": "DPO",           "rationale": "Regulatory and ethical obligation."},
        {"priority": "short_term", "action": "Implement DLP controls to detect future exfiltration", "responsible": "Network Sec",   "rationale": "Detect sensitive data leaving the network."},
        {"priority": "long_term",  "action": "Conduct Data Protection Impact Assessment (DPIA)",     "responsible": "DPO",           "rationale": "Identify and mitigate data handling risks proactively."},
    ],
    IncidentType.MALWARE: [
        {"priority": "immediate",  "action": "Quarantine and reimage infected endpoints",             "responsible": "IT Admin",      "rationale": "Fastest eradication for most malware families."},
        {"priority": "short_term", "action": "Update all AV/EDR signatures and run full scan",       "responsible": "SOC",           "rationale": "Ensure all variants are detected."},
        {"priority": "short_term", "action": "Add malware IOCs to SIEM detection rules",             "responsible": "SOC",           "rationale": "Detect re-infection attempts early."},
        {"priority": "long_term",  "action": "Enforce application whitelisting",                     "responsible": "CISO",          "rationale": "Prevents unauthorised executables from running."},
    ],
    IncidentType.UNAUTHORISED_ACCESS: [
        {"priority": "immediate",  "action": "Terminate active sessions and revoke access tokens",    "responsible": "IT Admin",      "rationale": "Evict attacker from the environment."},
        {"priority": "immediate",  "action": "Enforce MFA on all privileged accounts",               "responsible": "IT Admin",      "rationale": "Prevents credential-based re-entry."},
        {"priority": "short_term", "action": "Audit all user and service accounts for anomalies",    "responsible": "SOC",           "rationale": "Identify backdoor accounts created by attacker."},
        {"priority": "long_term",  "action": "Implement Privileged Access Management (PAM)",         "responsible": "CISO",          "rationale": "Centralise and audit all privileged access."},
    ],
    IncidentType.DDOS: [
        {"priority": "immediate",  "action": "Enable DDoS scrubbing service or CDN protection",      "responsible": "Network Eng",   "rationale": "Absorb or filter malicious traffic."},
        {"priority": "immediate",  "action": "Notify upstream ISP for volumetric attack assistance", "responsible": "IR Lead",       "rationale": "ISP can black-hole traffic at BGP level."},
        {"priority": "short_term", "action": "Implement rate-limiting and geo-blocking rules",       "responsible": "Network Eng",   "rationale": "Reduce attack surface."},
        {"priority": "long_term",  "action": "Conduct capacity planning and auto-scaling design",    "responsible": "DevOps / Arch", "rationale": "Absorb moderate attacks without manual intervention."},
    ],
}

_DEFAULT_RECOMMENDATIONS = [
    {"priority": "immediate",  "action": "Contain the incident",              "responsible": "SOC",      "rationale": "Limit blast radius."},
    {"priority": "short_term", "action": "Root cause analysis and patching",  "responsible": "IT Admin", "rationale": "Prevent recurrence."},
    {"priority": "long_term",  "action": "Review and update security policies","responsible": "CISO",     "rationale": "Continuous improvement."},
]


# ─────────────────────────────────────────────────────────────────────────────
# Helpers (unchanged)
# ─────────────────────────────────────────────────────────────────────────────

def _duration_string(created_at: datetime) -> str:
    delta = datetime.now(timezone.utc) - created_at
    total = int(delta.total_seconds()); h, rem = divmod(total, 3600); m, s = divmod(rem, 60)
    if h:  return f"{h}h {m}m"
    if m:  return f"{m}m {s}s"
    return f"{s}s"


def _cert_in_compliance(incident_type: IncidentType, severity: Severity) -> CertInCompliance:
    breach_types = {IncidentType.DATA_BREACH, IncidentType.RANSOMWARE, IncidentType.MALWARE}
    needs_reporting = incident_type in breach_types or severity in {Severity.CRITICAL, Severity.HIGH}
    notes = []
    if needs_reporting:
        notes.append("WARNING: CERT-In Directions 2022: This incident must be reported within 6 hours. Portal: https://www.cert-in.org.in/")
    notes.append("Ensure ICT infrastructure clocks are NTP-synchronised (CERT-In Directions 2022, Section 2(v)).")
    notes.append("Logs must be retained for a rolling 180-day period per CERT-In guidelines.")
    return CertInCompliance(
        reporting_within_6h=ComplianceStatus.PENDING if needs_reporting else ComplianceStatus.NOT_APPLICABLE,
        logs_retained_180_days=ComplianceStatus.PENDING,
        ict_infrastructure_synced=ComplianceStatus.PENDING,
        poc_registered=ComplianceStatus.PENDING,
        notes=notes,
    )


def _to_markdown(report: Report) -> str:
    """Full Markdown export — identical to the original implementation."""
    es = report.executive_summary; ts = report.threat_section
    fs = report.forensics_section; ps = report.playbook_section
    ci = report.cert_in_compliance; recs = report.recommendations
    lines: list[str] = []
    def h(level, text): lines.append(f"{'#'*level} {text}"); lines.append("")
    def line(text=""): lines.append(text)
    def hr(): lines.append("---"); lines.append("")

    h(1, "CyberSahayak Incident Report")
    line(f"**Title:**        {report.title}  ")
    line(f"**Report ID:**    `{report.report_id}`  ")
    line(f"**Incident ID:**  `{report.incident_id}`  ")
    line(f"**Generated:**    {report.generated_at.strftime('%Y-%m-%d %H:%M UTC')}  ")
    line(f"**Status:**       {report.status.value.upper()}  ")
    line(f"**Generated by:** {report.generated_by}  ")
    line(); hr()

    h(2, "Executive Summary")
    line("| Field              | Value |"); line("|--------------------|-------|")
    line(f"| Incident Type      | {es.incident_type} |"); line(f"| Severity           | **{es.severity.upper()}** |")
    line(f"| Current Status     | {es.status} |"); line(f"| Reported By        | {es.reported_by} |")
    line(f"| Time Open          | {es.duration_open} |"); line(f"| Affected Systems   | {', '.join(es.affected_systems) or 'None identified'} |")
    line(); h(3, "Key Findings")
    for f_ in es.key_findings: line(f"- {f_}")
    line(); h(3, "Immediate Actions Required")
    for a in es.immediate_actions: line(f"- {a}")
    line(); hr()

    h(2, "Threat Intelligence"); line(f"- **Total IOCs:** {ts.total_iocs}"); line(f"- **Combined risk:** `{ts.combined_risk:.2f}` / 1.00"); line()
    if ts.malicious_urls: h(3,"Malicious URLs"); [line(f"- `{u}`") for u in ts.malicious_urls]; line()
    hr()

    h(2, "Digital Forensics Findings"); line(f"- **Artifacts analysed:** {fs.total_artifacts}")
    if fs.suspicious_files: line(f"- **Suspicious files:** {', '.join(fs.suspicious_files)}")
    line()
    if fs.artifacts_analysed:
        h(3,"Artifact Details"); line("| Filename | Type | Risk Score | Flags |"); line("|----------|------|------------|-------|")
        for a in fs.artifacts_analysed: line(f"| `{a.get('filename','?')}` | {a.get('file_type','?')} | {a.get('risk_score','?')} | {', '.join(a.get('flags',[])) or '—'} |")
        line()
    if fs.timeline_events:
        h(3,"Forensic Timeline"); line("| Timestamp | Event | Description |"); line("|-----------|-------|-------------|")
        for ev in fs.timeline_events[:15]: line(f"| {str(ev.get('timestamp',''))[:19].replace('T',' ')} | {ev.get('event_type','?')} | {ev.get('description','?')} |")
        line()
    hr()

    h(2, f"Response Playbook: {ps.playbook_name}"); line(f"**ID:** `{ps.playbook_id}`  |  **Steps:** {ps.steps_total}"); line()
    for step in ps.steps:
        line(f"**Step {step.get('step','?')}: {step.get('action','')}**  ")
        line(f"- Responsible: {step.get('responsible','?')}  ")
        if step.get("tools"): line(f"- Tools: {', '.join(step['tools'])}  ")
        line()
    hr()

    h(2, "Recommendations")
    for priority, label in [("immediate","Immediate"),("short_term","Short Term"),("long_term","Long Term")]:
        items = [r for r in recs if r.priority == priority]
        if items:
            h(3, label)
            for item in items: line(f"**{item.action}**  "); line(f"- Responsible: {item.responsible}  "); line(f"- Rationale: _{item.rationale}_  "); line()
    hr()

    h(2, "CERT-In Compliance (India)"); line("*(CERT-In Directions on Information Security Practices, 2022)*"); line()
    line("| Requirement | Status |"); line("|-------------|--------|")
    line(f"| Reported to CERT-In within 6 hours | {ci.reporting_within_6h.value} |")
    line(f"| Logs retained 180 days             | {ci.logs_retained_180_days.value} |")
    line(f"| ICT infrastructure NTP-synced       | {ci.ict_infrastructure_synced.value} |")
    line(f"| Point of Contact registered         | {ci.poc_registered.value} |"); line()
    for note in ci.notes: line(f"> {note}"); line()
    hr()
    line(f"*Generated by {report.generated_by}.*  ")
    line("*Classification: CONFIDENTIAL*")
    return "\n".join(lines)


# ─────────────────────────────────────────────────────────────────────────────
# Public API  (all functions now accept db: Session)
_BENIGN_DOMAINS = (
    "adobe.com", "w3.org", "schema.org", "xml.org", "oasis-open.org",
    "openxmlformats.org", "github.com", "linkedin.com", "leetcode.com",
    "google.com", "microsoft.com", "apple.com", "purl.org", "iptc.org",
    "iso.org", "example.com"
)

def _sanitize_url(url: str) -> str:
    url = url.strip()
    return re.sub(r'[\),.;:\'\"#]+$', '', url)

def _is_suspicious_url(url: str) -> bool:
    cleaned = _sanitize_url(url).lower()
    if not (cleaned.startswith("http://") or cleaned.startswith("https://")):
        return False
    return not any(d in cleaned for d in _BENIGN_DOMAINS)


# ─────────────────────────────────────────────────────────────────────────────
# Public API  (all functions now accept db: Session)
# ─────────────────────────────────────────────────────────────────────────────

def generate_report(payload: ReportGenerateRequest, db: Session) -> Report:
    incident = incident_service.get_incident(payload.incident_id, db)
    if not incident:
        raise ValueError(f"Incident '{payload.incident_id}' not found.")

    # Extract URLs directly from incident description first
    desc_urls = re.findall(r'https?://[^\s]+', incident.description)
    clean_incident_urls = [_sanitize_url(u) for u in desc_urls if _is_suspicious_url(u)]

    # Only include high-risk artifacts (risk_score >= 0.70) that are not benign user documents
    high_risk_artifacts = db.query(ForensicArtifactORM).filter(ForensicArtifactORM.risk_score >= 0.70).all()
    suspicious_files = list(dict.fromkeys([
        r.filename for r in high_risk_artifacts 
        if not any(b in r.filename.lower() for b in ("resume", "question_bank", "sign", "bank_statement"))
    ]))
    malicious_hashes = list(dict.fromkeys([r.sha256 for r in high_risk_artifacts if r.filename in suspicious_files]))

    artifact_dicts = [
        {"filename": r.filename, "file_type": r.category, "risk_score": r.risk_score, "flags": r.risk_flags or [], "sha256": r.sha256}
        for r in high_risk_artifacts if r.filename in suspicious_files
    ]

    total_iocs = len(clean_incident_urls) + len(malicious_hashes)
    combined_risk = max([r.risk_score for r in high_risk_artifacts if r.filename in suspicious_files] + ([0.85] if clean_incident_urls else [0.40]))

    threat_section = ThreatSection(
        total_iocs=total_iocs,
        malicious_urls=clean_incident_urls[:5],
        phishing_texts=[],
        malicious_hashes=malicious_hashes[:5],
        combined_risk=round(combined_risk, 2),
    )
    forensics_section = ForensicsSection(
        total_artifacts=len(suspicious_files),
        artifacts_analysed=artifact_dicts,
        suspicious_files=suspicious_files,
        timeline_events=[],
        iocs_extracted={"urls": clean_incident_urls, "ip_addresses": [], "registry_keys": [], "suspicious_keywords": []}
    )
    playbook = incident_service.get_playbook(incident.incident_type)
    playbook_section = PlaybookSection(
        playbook_id=playbook.id,
        playbook_name=playbook.name,
        steps_total=len(playbook.steps),
        steps=[s.model_dump() for s in playbook.steps]
    )

    key_findings = [f"Incident category '{incident.incident_type.value}' logged with '{incident.severity.value}' severity."]
    if incident.affected_systems:
        key_findings.append(f"{len(incident.affected_systems)} system(s) flagged: {', '.join(incident.affected_systems)}.")
    if clean_incident_urls:
        key_findings.append(f"Suspicious URL(s) detected in incident telemetry: {', '.join(clean_incident_urls)}.")
    if suspicious_files:
        key_findings.append(f"{len(suspicious_files)} high-risk artifact(s) flagged: {', '.join(suspicious_files)}.")

    recs_raw = _RECOMMENDATIONS.get(incident.incident_type, _DEFAULT_RECOMMENDATIONS)
    immediate_actions = [r["action"] for r in recs_raw if r["priority"] == "immediate"]
    cert_in = _cert_in_compliance(incident.incident_type, incident.severity)

    now = datetime.now(timezone.utc)
    auto_title = payload.title or f"{incident.incident_type.value.title()} Incident — {incident.title}"

    report = Report(
        report_id=uuid4(),
        incident_id=payload.incident_id,
        title=auto_title,
        status=payload.status,
        generated_at=now,
        executive_summary=ExecutiveSummary(
            title=auto_title, incident_type=incident.incident_type.value,
            severity=incident.severity.value, status=incident.status.value,
            reported_by=incident.reported_by, affected_systems=incident.affected_systems,
            duration_open=_duration_string(incident.created_at),
            key_findings=key_findings, immediate_actions=immediate_actions,
        ),
        threat_section=threat_section,
        forensics_section=forensics_section,
        playbook_section=playbook_section,
        recommendations=[RecommendationItem(**r) for r in recs_raw],
        cert_in_compliance=cert_in,
    )

    row = ReportORM(
        id=str(report.report_id),
        incident_id=str(payload.incident_id),
        title=report.title,
        status=payload.status.value,
        content=report.model_dump(mode="json"),
        generated_at=now,
    )
    db.add(row)
    db.commit()
    logger.info("Report persisted: report_id=%s incident_id=%s", report.report_id, payload.incident_id)
    return report


def get_report(report_id: UUID, db: Session) -> Report | None:
    row = db.query(ReportORM).filter(ReportORM.id == str(report_id)).first()
    return _row_to_report(row) if row else None


def list_reports(db: Session) -> list[ReportSummary]:
    rows = db.query(ReportORM).order_by(ReportORM.generated_at.desc()).all()
    return [
        ReportSummary(
            id=UUID(r.id),
            report_id=UUID(r.id),
            incident_id=UUID(r.incident_id),
            title=r.title,
            severity=r.content.get("executive_summary", {}).get("severity", "unknown"),
            status=ReportStatus(r.status),
            generated_at=r.generated_at,
        )
        for r in rows
    ]


def export_markdown(report_id: UUID, db: Session) -> str | None:
    report = get_report(report_id, db)
    return _to_markdown(report) if report else None

def _generate_nccrp_markdown(report: Report, incident_description: str = "") -> str:
    """Format the report into a clean, official NCCRP 1930 legal complaint template."""
    lines: list[str] = []
    def h(level, text): lines.append(f"{'#'*level} {text}"); lines.append("")
    def line(text=""): lines.append(text)
    
    # Financial indicators extraction
    upi_match = re.search(r'([a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64})', incident_description)
    amt_match = re.search(r'(?:Rs\.?|INR|₹)\s*(\d+(?:,\d+)*(?:\.\d{1,2})?)', incident_description, re.IGNORECASE)
    utr_match = re.search(r'\b(?:UTR|Txn|Ref)[-\s#:]*([A-Za-z0-9]{8,22})\b', incident_description, re.IGNORECASE)
    acc_match = re.search(r'(?:account|acc|a/c|a/c\s+no|acct)(?:\s+(?:number|no|num))?[\s#.:]*(\d{9,18})', incident_description, re.IGNORECASE)
    if not acc_match:
        candidates = re.findall(r'\b\d{9,18}\b', incident_description)
        utr_val = utr_match.group(1) if utr_match else ""
        for cand in candidates:
            if cand != utr_val:
                acc_match = cand
                break

    es = report.executive_summary
    ts = report.threat_section
    fs = report.forensics_section
    
    h(1, "Cyber Crime Complaint Application (NCCRP / 1930)")
    line("**To,**")
    line("The Station House Officer (SHO),")
    line("Cyber Crime Police Station / Local Police Station,")
    line("[City / District, State]")
    line("(Copy to: National Cyber Crime Reporting Portal – Helpline 1930 / cybercrime.gov.in)")
    line()
    line(f"**Subject:** Formal Complaint regarding Cyber Crime / Online Fraud ({es.incident_type})")
    line()
    line("Respected Sir / Madam,")
    line()
    
    h(2, "1. Particulars of the Complainant")
    line(f"- **Name:** {es.reported_by}")
    line("- **Mobile Number:** ______________________")
    line("- **Email ID:** ______________________")
    line("- **Address:** ______________________")
    line()
    
    h(2, "2. Statement of Facts / Incident Details")
    line(f"- **Date of Incident:** {report.generated_at.strftime('%Y-%m-%d')}")
    line(f"- **Category:** {es.incident_type}")
    clean_desc = incident_description.strip()
    if clean_desc:
        line(f"- **Incident Summary:** {clean_desc}")
    elif es.key_findings:
        line(f"- **Incident Summary:** {'; '.join(es.key_findings)}")
    line()
    
    h(2, "3. Financial Transaction Details")
    has_financial = False
    fin_lines = []
    if upi_match:
        has_financial = True
        fin_lines.append(f"- **Suspect UPI ID:** `{upi_match.group(1)}`")
    if acc_match:
        has_financial = True
        acc_str = acc_match.group(1) if hasattr(acc_match, 'group') else acc_match
        fin_lines.append(f"- **Suspect Bank Account Number:** `{acc_str}`")
    if amt_match:
        has_financial = True
        fin_lines.append(f"- **Amount Defrauded (INR):** Rs. {amt_match.group(1)}")
    if utr_match:
        has_financial = True
        fin_lines.append(f"- **Transaction UTR / Reference ID:** `{utr_match.group(1)}`")

    if has_financial:
        for fl in fin_lines:
            line(fl)
    else:
        line("- **Status:** Not applicable / No direct financial loss or monetary transfer reported in this complaint.")
    line()

    h(2, "4. Evidence Attached (Technical Indicators)")
    desc_urls = re.findall(r'https?://[^\s]+', incident_description)
    clean_desc_urls = [_sanitize_url(u) for u in desc_urls if _is_suspicious_url(u)]
    combined_urls = list(dict.fromkeys(clean_desc_urls + [_sanitize_url(u) for u in ts.malicious_urls if _is_suspicious_url(u)]))
    verified_hashes = [h_val for h_val in ts.malicious_hashes if len(h_val) == 64]
    verified_files = list(dict.fromkeys([sf for sf in fs.suspicious_files if not any(b in sf.lower() for b in ("resume", "question_bank", "sign"))]))

    has_evidence = False
    if combined_urls:
        has_evidence = True
        line("- **Suspect / Malicious URLs:**")
        for u in combined_urls[:5]:
            line(f"  - `{u}`")
    if verified_hashes:
        has_evidence = True
        line("- **Malicious File Hashes (SHA-256):**")
        for h_val in verified_hashes[:5]:
            line(f"  - `{h_val}`")
    if verified_files:
        has_evidence = True
        line("- **Flagged Malicious Files:**")
        for sf in verified_files[:5]:
            line(f"  - `{sf}`")

    if not has_evidence:
        line("- **Status:** Primary digital evidence (email headers, screenshot artifacts, or device logs) preserved by complainant for the investigating officer.")
    line()
    
    h(2, "5. Prayer for Action (Legal Provisions)")
    bns_citation = "Section 318 of the Bharatiya Nyaya Sanhita, 2023 (Cheating by Personation) and Section 66D of the Information Technology Act, 2000"
    if "ransom" in es.incident_type.lower() or "malware" in es.incident_type.lower():
        bns_citation = "Section 308 of the Bharatiya Nyaya Sanhita, 2023 (Extortion) and Section 66/66F of the Information Technology Act, 2000"
    elif "breach" in es.incident_type.lower() or "unauthori" in es.incident_type.lower():
        bns_citation = "Section 43 and Section 66 of the Information Technology Act, 2000 (Data Theft & Unauthorized Access)"
    
    line("I respectfully request the Cyber Crime Police Station / 1930 Helpline to:")
    line(f"1. Formally register this complaint / FIR under **{bns_citation}**.")
    line("2. Issue immediate data preservation notices under Section 94 of Bharatiya Nagarik Suraksha Sanhita (BNSS), 2023 to intermediary service providers, banks, and telecom operators.")
    if has_financial:
        line("3. Issue urgent lien / freeze directions under Section 106 of BNSS, 2023 to the beneficiary banking institutions to restrict dissipation of defrauded funds.")
    line("4. Take necessary investigative steps to trace the perpetrators and protect further citizens from this cyber attack.")
    line()
    line("---")
    line()
    line("**Complainant Signature:** ___________________________")
    line(f"**Name:** {es.reported_by}")
    line(f"**Date:** {report.generated_at.strftime('%Y-%m-%d')}")
    
    return "\n".join(lines)



def export_nccrp_dossier(report_id: UUID, db: Session) -> str | None:
    report = get_report(report_id, db)
    if not report:
        return None
    row = db.query(IncidentORM).filter(IncidentORM.id == str(report.incident_id)).first()
    description = row.description if row else ""
    return _generate_nccrp_markdown(report, description)
