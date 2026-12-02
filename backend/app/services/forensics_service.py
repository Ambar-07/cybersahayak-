"""
CyberSahayak - Digital Forensics Service  (DB-backed)
All in-memory dicts/lists replaced with PostgreSQL via SQLAlchemy.
The analysis pipeline (hashing, entropy, string extraction) is completely unchanged.
"""
from __future__ import annotations

import hashlib
import io
import logging
import math
import re
import string
import zipfile
from collections import Counter
from datetime import datetime, timezone
from uuid import UUID, uuid4
import httpx

from sqlalchemy.orm import Session
from app.core.config import get_settings

settings = get_settings()

from app.models.forensics import (
    ArtifactSummary,
    EntropyResult,
    ExtractedStrings,
    FileCategory,
    FileTypeInfo,
    ForensicReport,
    HashSet,
    RiskFlag,
    TimelineEvent,
    TimelineEventType,
    TimelineManualEntryRequest,
)
from app.models.orm import ForensicArtifactORM, TimelineEventORM

logger = logging.getLogger(__name__)


# ─────────────────────────────────────────────────────────────────────────────
# ORM ↔ Pydantic converters
# ─────────────────────────────────────────────────────────────────────────────

def _row_to_report(row: ForensicArtifactORM) -> ForensicReport:
    """Reconstruct a ForensicReport from its JSON column."""
    return ForensicReport.model_validate(row.full_report)


def _row_to_summary(row: ForensicArtifactORM) -> ArtifactSummary:
    return ArtifactSummary(
        report_id=UUID(row.id),
        filename=row.filename,
        file_size=row.file_size,
        sha256=row.sha256,
        category=FileCategory(row.category),
        risk_score=row.risk_score,
        risk_flags=[RiskFlag(f) for f in (row.risk_flags or [])],
        analysed_at=row.analysed_at,
    )


def _row_to_timeline_event(row: TimelineEventORM) -> TimelineEvent:
    return TimelineEvent(
        event_id=UUID(row.id),
        timestamp=row.timestamp,
        event_type=TimelineEventType(row.event_type),
        description=row.description,
        artifact=row.artifact,
        metadata=row.event_metadata or {},
    )


# ─────────────────────────────────────────────────────────────────────────────
# Analysis engine (UNCHANGED from Step 4)
# ─────────────────────────────────────────────────────────────────────────────

_SUSPICIOUS_TLDS = {".tk",".ml",".ga",".cf",".gq",".xyz",".top",".click",".download",".win",".stream",".gdn",".racing"}

_MAGIC_SIGNATURES: list[tuple[int, bytes, str, FileCategory, str, str]] = [
    (0, b"\x4d\x5a",             "PE32 Executable (Windows)",           FileCategory.EXECUTABLE, "application/x-msdownload",        ".exe"),
    (0, b"\x7fELF",              "ELF Executable (Linux)",              FileCategory.EXECUTABLE, "application/x-executable",        ".elf"),
    (0, b"\xfe\xed\xfa\xce",     "Mach-O 32-bit Executable",           FileCategory.EXECUTABLE, "application/x-mach-binary",       ".macho"),
    (0, b"\xca\xfe\xba\xbe",     "Mach-O Fat Binary",                  FileCategory.EXECUTABLE, "application/x-mach-binary",       ".macho"),
    (0, b"PK\x03\x04",           "ZIP Archive",                         FileCategory.ARCHIVE,    "application/zip",                 ".zip"),
    (0, b"\x52\x61\x72\x21",     "RAR Archive",                         FileCategory.ARCHIVE,    "application/x-rar-compressed",    ".rar"),
    (0, b"\x1f\x8b",             "GZIP Archive",                        FileCategory.ARCHIVE,    "application/gzip",                ".gz"),
    (0, b"BZh",                  "BZIP2 Archive",                        FileCategory.ARCHIVE,    "application/x-bzip2",             ".bz2"),
    (0, b"7z\xbc\xaf\x27\x1c",   "7-Zip Archive",                       FileCategory.ARCHIVE,    "application/x-7z-compressed",    ".7z"),
    (0, b"%PDF",                  "PDF Document",                        FileCategory.DOCUMENT,   "application/pdf",                 ".pdf"),
    (0, b"\xd0\xcf\x11\xe0",     "Microsoft OLE2 Document",             FileCategory.DOCUMENT,   "application/msword",              ".doc"),
    (0, b"{\x5c\x72\x74\x66",    "Rich Text Format (RTF)",              FileCategory.DOCUMENT,   "application/rtf",                 ".rtf"),
    (0, b"\xff\xd8\xff",         "JPEG Image",                          FileCategory.IMAGE,      "image/jpeg",                      ".jpg"),
    (0, b"\x89PNG\r\n\x1a\n",    "PNG Image",                           FileCategory.IMAGE,      "image/png",                       ".png"),
    (0, b"GIF89a",               "GIF Image",                           FileCategory.IMAGE,      "image/gif",                       ".gif"),
    (0, b"SQLite format 3\x00",  "SQLite Database",                     FileCategory.DATABASE,   "application/x-sqlite3",           ".db"),
]

_SCRIPT_EXTENSIONS = {".py":"Python Script",".sh":"Shell Script",".ps1":"PowerShell Script",".bat":"Windows Batch File",".cmd":"CMD Script",".vbs":"VBScript",".js":"JavaScript",".rb":"Ruby Script",".pl":"Perl Script",".php":"PHP Script"}

_RE_URL      = re.compile(r"https?://[^\s\"'<>]{8,}", re.IGNORECASE)
_RE_IP       = re.compile(r"\b(?:\d{1,3}\.){3}\d{1,3}\b")
_RE_EMAIL    = re.compile(r"[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}")
_RE_REGISTRY = re.compile(r"(?:HKEY_LOCAL_MACHINE|HKLM|HKEY_CURRENT_USER|HKCU|HKEY_CLASSES_ROOT|HKEY_USERS|HKEY_CURRENT_CONFIG)[\\\/][^\s\"'<>]{4,}", re.IGNORECASE)

_SUSPICIOUS_KEYWORDS = ["cmd.exe","powershell","wscript","cscript","mshta","CreateObject","Shell.Application","WScript.Shell","base64","invoke-expression","iex","downloadstring","WebClient","Net.WebClient","FromBase64String","VirtualAlloc","WriteProcessMemory","CreateRemoteThread","RegOpenKey","RegSetValue","HKEY_","mimikatz","sekurlsa","lsass","/etc/passwd","/etc/shadow","nc -e","netcat","reverse shell"]

MIN_STRING_LEN = 6


def _compute_hashes(data: bytes) -> HashSet:
    return HashSet(md5=hashlib.md5(data).hexdigest(), sha1=hashlib.sha1(data).hexdigest(), sha256=hashlib.sha256(data).hexdigest(), sha512=hashlib.sha512(data).hexdigest())


_COMPRESSED_EXTENSIONS = {".zip", ".rar", ".gz", ".bz2", ".7z", ".pdf", ".docx", ".xlsx", ".pptx", ".odt", ".ods", ".jpg", ".png", ".gif", ".apk"}

_DANGEROUS_APK_PERMISSIONS = (
    "RECEIVE_SMS", "READ_SMS", "SEND_SMS", "BIND_ACCESSIBILITY_SERVICE",
    "SYSTEM_ALERT_WINDOW", "REQUEST_INSTALL_PACKAGES", "READ_CONTACTS", "CALL_PHONE",
)


def _is_apk_zip(data: bytes) -> bool:
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as zf:
            names = set(zf.namelist())
            return "AndroidManifest.xml" in names and "classes.dex" in names
    except (zipfile.BadZipFile, Exception):
        return False


def _inspect_apk(data: bytes) -> list[str]:
    """Extract high-risk permission and dropper indicators from an APK using stdlib zipfile."""
    findings: list[str] = []
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as zf:
            names = zf.namelist()
            if "AndroidManifest.xml" in names:
                manifest_raw = zf.read("AndroidManifest.xml")
                # Android binary XML stores strings in UTF-16LE or UTF-8 pools
                text_utf8 = manifest_raw.decode("utf-8", errors="ignore")
                text_utf16 = manifest_raw.decode("utf-16le", errors="ignore")
                combined = text_utf8 + "\n" + text_utf16
                for perm in _DANGEROUS_APK_PERMISSIONS:
                    if perm in combined:
                        findings.append(f"APK permission: {perm}")
            for name in names:
                lower = name.lower()
                if (lower.startswith(("assets/", "res/")) and lower.endswith((".apk", ".dex", ".so"))):
                    findings.append(f"Embedded payload in APK: {name}")
    except (zipfile.BadZipFile, Exception):
        pass
    return findings


def _detect_file_type(data: bytes, filename: str) -> FileTypeInfo:
    for offset, magic, label, category, mime, ext in _MAGIC_SIGNATURES:
        if data[offset: offset + len(magic)] == magic:
            if magic == b"PK\x03\x04":
                if _is_apk_zip(data):
                    label, category, mime, ext = "Android Application Package (APK)", FileCategory.EXECUTABLE, "application/vnd.android.package-archive", ".apk"
                elif filename.lower().endswith((".docx",".xlsx",".pptx",".odt",".ods")):
                    label, category, mime, ext = "Office Open XML Document", FileCategory.DOCUMENT, "application/vnd.openxmlformats-officedocument", "."+filename.rsplit(".",1)[-1].lower()
            return FileTypeInfo(detected_type=label, category=category, mime_type=mime, magic_bytes=data[:8].hex(), extension_hint=ext)
    ext_lower = "."+filename.rsplit(".",1)[-1].lower() if "." in filename else ""
    if ext_lower in _SCRIPT_EXTENSIONS:
        return FileTypeInfo(detected_type=_SCRIPT_EXTENSIONS[ext_lower], category=FileCategory.SCRIPT, mime_type="text/plain", magic_bytes=data[:8].hex(), extension_hint=ext_lower)
    try:
        data[:512].decode("utf-8")
        return FileTypeInfo(detected_type="Plain Text File", category=FileCategory.UNKNOWN, mime_type="text/plain", magic_bytes=data[:8].hex(), extension_hint=".txt")
    except UnicodeDecodeError:
        return FileTypeInfo(detected_type="Unknown Binary", category=FileCategory.UNKNOWN, mime_type="application/octet-stream", magic_bytes=data[:8].hex(), extension_hint=".bin")


def _shannon_entropy(data: bytes) -> float:
    if not data: return 0.0
    counts = Counter(data); length = len(data)
    return -sum((c/length)*math.log2(c/length) for c in counts.values() if c > 0)


def _analyse_entropy(data: bytes, file_type: FileTypeInfo | None = None) -> EntropyResult:
    overall = _shannon_entropy(data)
    sections = [{"offset": i, "entropy": round(_shannon_entropy(data[i:i+512]),3)} for i in range(0, min(len(data),8192), 512)]
    is_compressed_fmt = bool(
        file_type and (
            file_type.category in (FileCategory.ARCHIVE, FileCategory.IMAGE, FileCategory.MEDIA)
            or file_type.extension_hint in _COMPRESSED_EXTENSIONS
        )
    )
    if overall >= 7.5:
        interp = "High entropy — normal for compressed/media format" if is_compressed_fmt else "Likely encrypted or packed (very high entropy)"
        sus = not is_compressed_fmt
    elif overall >= 6.5:
        interp = "Normal compressed format entropy" if is_compressed_fmt else "Possibly compressed or obfuscated (high entropy)"
        sus = not is_compressed_fmt
    elif overall >= 5.0: interp, sus = "Mixed content — normal for executables", False
    elif overall >= 3.0: interp, sus = "Structured data or text (moderate entropy)", False
    else:                interp, sus = "Highly repetitive or sparse content (low entropy)", False
    return EntropyResult(overall_entropy=round(overall,4), interpretation=interp, is_suspicious=sus, section_entropies=sections)


def _extract_strings(data: bytes) -> ExtractedStrings:
    printable = set(string.printable.encode()); found: list[str] = []; current: list[int] = []
    for byte in data:
        if byte in printable and byte not in (ord("\r"),ord("\n"),ord("\t")): current.append(byte)
        else:
            if len(current) >= MIN_STRING_LEN: found.append(bytes(current).decode("ascii","ignore"))
            current = []
    if len(current) >= MIN_STRING_LEN: found.append(bytes(current).decode("ascii","ignore"))
    all_strings = found[:500]; joined = "\n".join(all_strings)
    urls = _RE_URL.findall(joined)[:30]
    ips  = list({ip for ip in _RE_IP.findall(joined) if not ip.startswith(("127.","0.","255."))})[:30]
    emails = _RE_EMAIL.findall(joined)[:20]
    reg_keys = _RE_REGISTRY.findall(joined)[:20]
    suspicious = [kw for kw in _SUSPICIOUS_KEYWORDS if kw.lower() in joined.lower()]
    return ExtractedStrings(total_found=len(found), printable_strings=all_strings[:100], urls=urls, ip_addresses=ips, email_addresses=emails, registry_keys=reg_keys, suspicious_keywords=suspicious)


def _compute_risk(entropy: EntropyResult, strings: ExtractedStrings, file_type: FileTypeInfo, filename: str, data: bytes) -> tuple[list[RiskFlag], float]:
    flags: list[RiskFlag] = []; score = 0.0
    if entropy.is_suspicious:
        flags.append(RiskFlag.HIGH_ENTROPY); score += 0.30 if entropy.overall_entropy >= 7.5 else 0.20
    if strings.suspicious_keywords or strings.ip_addresses or strings.registry_keys:
        flags.append(RiskFlag.SUSPICIOUS_STRINGS); score += min(0.05*(len(strings.suspicious_keywords)+len(strings.ip_addresses)),0.30)
    if file_type.category == FileCategory.DOCUMENT and b"\x4d\x5a\x90\x00" in data[:8192]:
        flags.append(RiskFlag.EXECUTABLE_IN_DOC); score += 0.40
    if len(filename.split(".")) >= 3:
        flags.append(RiskFlag.DOUBLE_EXTENSION); score += 0.25
    if data.count(b"\x00") / max(len(data),1) > 0.40:
        flags.append(RiskFlag.NULL_BYTE_PADDING); score += 0.10
    return flags, round(min(score,1.0),4)


# ─────────────────────────────────────────────────────────────────────────────
# Timeline helper
# ─────────────────────────────────────────────────────────────────────────────

def _persist_timeline_event(
    db: Session,
    event_type: TimelineEventType,
    description: str,
    artifact: str | None = None,
    metadata: dict | None = None,
    timestamp: datetime | None = None,
) -> TimelineEvent:
    row = TimelineEventORM(
        id=str(uuid4()),
        timestamp=timestamp or datetime.now(timezone.utc),
        event_type=event_type.value,
        description=description,
        artifact=artifact,
        event_metadata=metadata or {},
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _row_to_timeline_event(row)


# ─────────────────────────────────────────────────────────────────────────────
# Public API  (all functions now accept db: Session)
# ─────────────────────────────────────────────────────────────────────────────

async def analyse_file(data: bytes, filename: str, db: Session) -> ForensicReport:
    logger.info("Forensic analysis: filename=%s size=%d", filename, len(data))

    hashes    = _compute_hashes(data)
    file_type = _detect_file_type(data, filename)
    entropy   = _analyse_entropy(data, file_type)
    strings   = _extract_strings(data)
    flags, risk_score = _compute_risk(entropy, strings, file_type, filename, data)

    apk_summary = ""
    if file_type.extension_hint == ".apk":
        apk_findings = _inspect_apk(data)
        if apk_findings:
            strings.suspicious_keywords = list(dict.fromkeys(strings.suspicious_keywords + apk_findings))
            if RiskFlag.SUSPICIOUS_APK not in flags:
                flags.append(RiskFlag.SUSPICIOUS_APK)
            risk_score = round(min(risk_score + 0.25 + 0.15 * len(apk_findings), 1.0), 4)
            apk_summary = f"APK Alert: Detected {len(apk_findings)} high-risk Android indicator(s) ({', '.join(apk_findings[:3])}). "

    vt_summary = ""
    vt_key = settings.VIRUSTOTAL_API_KEY
    if vt_key:
        try:
            headers = {"x-apikey": vt_key}
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.get(
                    f"https://www.virustotal.com/api/v3/files/{hashes.sha256}",
                    headers=headers
                )
                if resp.status_code == 200:
                    stats = resp.json().get("data", {}).get("attributes", {}).get("last_analysis_stats", {})
                    malicious = stats.get("malicious", 0)
                    if malicious > 0:
                        if RiskFlag.KNOWN_MALWARE not in flags:
                            flags.append(RiskFlag.KNOWN_MALWARE)
                        risk_score = 1.0
                        vt_summary = f"VirusTotal Alert: Flagged as malicious by {malicious} security vendors. "
                    else:
                        vt_summary = "VirusTotal: Scanned clean by all security vendors. "
                elif resp.status_code == 404:
                    vt_summary = "VirusTotal: File has never been seen before. "
        except Exception as e:
            logger.warning("VirusTotal lookup failed in analyse_file: %s", e)

    now = datetime.now(timezone.utc)
    report = ForensicReport(
        report_id=uuid4(),
        filename=filename,
        file_size=len(data),
        analysed_at=now,
        hashes=hashes,
        file_type=file_type,
        entropy=entropy,
        strings=strings,
        risk_flags=flags,
        risk_score=risk_score,
        summary=(
            f"{vt_summary}{apk_summary}"
            f"File '{filename}' ({len(data):,} bytes) analysed. "
            f"Type: {file_type.detected_type}. "
            f"Entropy: {entropy.overall_entropy:.2f} ({entropy.interpretation}). "
            f"Risk score: {risk_score:.2f}/1.00. "
            f"Flags: {[f.value for f in flags] or 'none'}."
        ),
    )

    row = ForensicArtifactORM(
        id=str(report.report_id),
        filename=filename,
        file_size=len(data),
        sha256=hashes.sha256,
        category=file_type.category.value,
        risk_score=risk_score,
        risk_flags=[f.value for f in flags],
        full_report=report.model_dump(mode="json"),
        analysed_at=now,
    )
    db.add(row)
    db.commit()

    _persist_timeline_event(
        db, TimelineEventType.FILE_ANALYSED,
        f"Forensic analysis completed for '{filename}'",
        artifact=filename,
        metadata={"sha256": hashes.sha256, "risk_score": risk_score, "flags": [f.value for f in flags]},
        timestamp=now,
    )
    logger.info("Artifact persisted: id=%s risk=%.2f", report.report_id, risk_score)
    return report


def get_report(report_id: UUID, db: Session) -> ForensicReport | None:
    row = db.query(ForensicArtifactORM).filter(ForensicArtifactORM.id == str(report_id)).first()
    return _row_to_report(row) if row else None


def list_artifacts(db: Session) -> list[ArtifactSummary]:
    rows = db.query(ForensicArtifactORM).order_by(ForensicArtifactORM.analysed_at.desc()).all()
    return [_row_to_summary(r) for r in rows]


def get_timeline(db: Session) -> list[TimelineEvent]:
    rows = db.query(TimelineEventORM).order_by(TimelineEventORM.timestamp.desc()).all()
    return [_row_to_timeline_event(r) for r in rows]


def add_manual_timeline_event(payload: TimelineManualEntryRequest, db: Session) -> TimelineEvent:
    return _persist_timeline_event(
        db, TimelineEventType.MANUAL_ENTRY,
        payload.description, artifact=payload.artifact,
        metadata=payload.metadata, timestamp=payload.timestamp,
    )


def hash_only(data: bytes, filename: str, db: Session) -> HashSet:
    hashes = _compute_hashes(data)
    _persist_timeline_event(
        db, TimelineEventType.HASH_COMPUTED,
        f"Hashes computed for '{filename}'",
        artifact=filename, metadata={"sha256": hashes.sha256},
    )
    return hashes
