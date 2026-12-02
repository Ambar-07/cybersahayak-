"""
CyberSahayak - Digital Forensics Models
Pydantic schemas for all forensics operations.
"""
from __future__ import annotations

from datetime import datetime
from enum import Enum
from uuid import UUID

from pydantic import BaseModel, Field


# ── Enums ─────────────────────────────────────────────────────────────────────

class FileCategory(str, Enum):
    EXECUTABLE   = "executable"
    DOCUMENT     = "document"
    ARCHIVE      = "archive"
    IMAGE        = "image"
    SCRIPT       = "script"
    MEDIA        = "media"
    DATABASE     = "database"
    UNKNOWN      = "unknown"


class RiskFlag(str, Enum):
    HIGH_ENTROPY        = "high_entropy"          # likely packed/encrypted
    SUSPICIOUS_STRINGS  = "suspicious_strings"    # IPs, URLs, registry keys
    EXECUTABLE_IN_DOC   = "executable_in_doc"     # PE header inside Office file
    DOUBLE_EXTENSION    = "double_extension"      # e.g. invoice.pdf.exe
    LARGE_SLACK_SPACE   = "large_slack_space"
    NULL_BYTE_PADDING   = "null_byte_padding"
    KNOWN_MALWARE       = "known_malware"         # VT flagged
    SUSPICIOUS_APK      = "suspicious_apk"        # APK with dangerous permissions/droppers


class TimelineEventType(str, Enum):
    FILE_CREATED    = "file_created"
    FILE_MODIFIED   = "file_modified"
    FILE_ACCESSED   = "file_accessed"
    FILE_ANALYSED   = "file_analysed"
    HASH_COMPUTED   = "hash_computed"
    MANUAL_ENTRY    = "manual_entry"


# ── Hash result ───────────────────────────────────────────────────────────────

class HashSet(BaseModel):
    md5:    str
    sha1:   str
    sha256: str
    sha512: str


# ── Magic bytes / file type ───────────────────────────────────────────────────

class FileTypeInfo(BaseModel):
    detected_type:  str           # e.g. "PE32 Executable"
    category:       FileCategory
    mime_type:      str
    magic_bytes:    str           # hex representation of first bytes
    extension_hint: str           # recommended extension


# ── String extraction ─────────────────────────────────────────────────────────

class ExtractedStrings(BaseModel):
    total_found:        int
    printable_strings:  list[str]    # all printable strings ≥ min_length
    urls:               list[str]
    ip_addresses:       list[str]
    registry_keys:      list[str]
    email_addresses:    list[str]
    suspicious_keywords: list[str]


# ── Entropy analysis ──────────────────────────────────────────────────────────

class EntropyResult(BaseModel):
    overall_entropy:   float       # Shannon entropy 0.0–8.0
    interpretation:    str         # plain text / compressed / encrypted
    is_suspicious:     bool        # True if entropy > 7.0 (likely packed)
    section_entropies: list[dict]  # [{offset, entropy}] for 512-byte windows


# ── Full forensic report ──────────────────────────────────────────────────────

class ForensicReport(BaseModel):
    report_id:      UUID
    filename:       str
    file_size:      int            # bytes
    analysed_at:    datetime

    hashes:         HashSet
    file_type:      FileTypeInfo
    entropy:        EntropyResult
    strings:        ExtractedStrings
    risk_flags:     list[RiskFlag]
    risk_score:     float          # 0.0–1.0
    summary:        str


# ── Timeline ──────────────────────────────────────────────────────────────────

class TimelineEvent(BaseModel):
    event_id:    UUID
    timestamp:   datetime
    event_type:  TimelineEventType
    description: str
    artifact:    str | None        # filename or artifact reference
    metadata:    dict              = Field(default_factory=dict)


class TimelineManualEntryRequest(BaseModel):
    timestamp:   datetime
    description: str = Field(..., min_length=5)
    artifact:    str | None = None
    metadata:    dict       = Field(default_factory=dict)


class TimelineResponse(BaseModel):
    total:  int
    events: list[TimelineEvent]


# ── Artifact registry ─────────────────────────────────────────────────────────

class ArtifactSummary(BaseModel):
    report_id:   UUID
    filename:    str
    file_size:   int
    sha256:      str
    category:    FileCategory
    risk_score:  float
    risk_flags:  list[RiskFlag]
    analysed_at: datetime


class ArtifactListResponse(BaseModel):
    total:     int
    artifacts: list[ArtifactSummary]
