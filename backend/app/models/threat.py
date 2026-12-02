"""
CyberSahayak - Threat Detection Models
Pydantic schemas for request and response payloads.
"""
from enum import Enum
from pydantic import BaseModel, HttpUrl, field_validator


# ── Shared enums ─────────────────────────────────────────────────────────────

class ThreatLevel(str, Enum):
    SAFE = "safe"
    SUSPICIOUS = "suspicious"
    MALICIOUS = "malicious"
    UNKNOWN = "unknown"


# ── URL Analysis ──────────────────────────────────────────────────────────────

class URLScanRequest(BaseModel):
    url: str

    @field_validator("url")
    @classmethod
    def url_must_not_be_empty(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("URL must not be empty.")
        return v.strip()


class URLScanResponse(BaseModel):
    url: str
    is_safe: bool
    verdict: ThreatLevel = ThreatLevel.SAFE
    category: str = "Website / URL"
    flags: list[str] = []
    risk_score: float = 0.0     # 0.0 (clean) → 1.0 (definitely malicious)
    details: str = ""
    summary: str = ""
    threat_engines: dict[str, str] = {}
    recommendations: list[str] = []


# ── Phishing Text Analysis ────────────────────────────────────────────────────

class PhishingAnalysisRequest(BaseModel):
    text: str

    @field_validator("text")
    @classmethod
    def text_must_not_be_empty(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Text must not be empty.")
        return v.strip()


class PhishingAnalysisResponse(BaseModel):
    threat_level: ThreatLevel
    verdict: ThreatLevel = ThreatLevel.SAFE
    category: str = "SMS / Message Scam"
    indicators: list[str] = []
    score: float = 0.0
    details: str = ""
    summary: str = ""
    threat_engines: dict[str, str] = {}
    recommendations: list[str] = []


# ── File Hash Analysis ────────────────────────────────────────────────────────

class FileHashRequest(BaseModel):
    hash_value: str
    hash_type: str = "sha256"

    @field_validator("hash_value")
    @classmethod
    def hash_must_be_hex(cls, v: str) -> str:
        v = v.strip().lower()
        if not all(c in "0123456789abcdef" for c in v):
            raise ValueError("Hash must be a valid hex string.")
        return v

    @field_validator("hash_type")
    @classmethod
    def supported_hash_types(cls, v: str) -> str:
        allowed = {"md5", "sha1", "sha256", "sha512"}
        v = v.lower()
        if v not in allowed:
            raise ValueError(f"hash_type must be one of {allowed}.")
        return v


class FileHashResponse(BaseModel):
    hash_value: str
    hash_type: str
    threat_level: ThreatLevel
    verdict: ThreatLevel = ThreatLevel.SAFE
    known_malware: bool
    family: str | None = None
    details: str = ""
    summary: str = ""
    threat_engines: dict[str, str] = {}
    recommendations: list[str] = []
