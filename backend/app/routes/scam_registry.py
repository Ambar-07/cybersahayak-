"""
CyberSahayak - Community UPI, Phone & Domain Scam Registry
Crowdsourced Indian cyber-fraud reputation engine with automatic incident ingestion.
"""
from __future__ import annotations

import logging
import re
from datetime import datetime, timezone
from urllib.parse import urlparse
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.models.orm import ScamIndicatorORM, ScanRecordORM, UserORM

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1/scam-registry", tags=["Scam Registry"])

# Known legitimate Indian UPI PSP handles (non-exhaustive, used for high-confidence VPA detection)
_UPI_HANDLES = {
    "okhdfcbank", "okaxis", "oksbi", "okicici", "ybl", "ibl", "axl", "paytm",
    "upi", "apl", "sbi", "hdfcbank", "icici", "axisbank", "kotak", "indus",
    "federal", "pnb", "bob", "barodampay", "cnrb", "uboi", "idbi", "idfcbank",
    "rbl", "yesbank", "airtel", "jio", "pingpay", "fbl", "waaxis", "wahdfcbank",
    "waicici", "wasbi", "slice", "jupiteraxis", "naviaxis", "ptsbi", "pthdfc",
    "ptaxis", "ptyes", "fam", "superyes",
}

_EMAIL_TLDS = (".com", ".in", ".org", ".net", ".edu", ".gov", ".co", ".io", ".ai")

_IMPERSONATION_TERMS = (
    "electricity", "bijli", "discom", "kyc", "sbi", "hdfc", "icici", "rbi",
    "customs", "police", "cbi", "trai", "refund", "helpline", "support",
    "verify", "pmkisan", "incometax", "aadhaar", "panupdate", "lottery",
    "prize", "reward", "cashback", "jobtask", "vipearn", "indiapost",
)

_RE_UPI = re.compile(r"\b([a-zA-Z0-9.\-_]{2,120}@[a-zA-Z]{2,40})\b")
_RE_PHONE = re.compile(r"(?:\+91[\s\-]?|0)?([6-9]\d{9})\b")
_RE_AMOUNT = re.compile(r"(?:Rs\.?|INR|₹)\s*(\d+(?:,\d+)*(?:\.\d{1,2})?)", re.IGNORECASE)
_RE_URL = re.compile(r"https?://[^\s\"'<>]+", re.IGNORECASE)


def normalize_indicator(raw: str) -> tuple[str, str]:
    """
    Detect indicator type ('upi' | 'phone' | 'domain') and return (type, normalized_value).
    Raises ValueError if input is empty or unclassifiable.
    """
    s = (raw or "").strip()
    if not s:
        raise ValueError("Indicator cannot be empty.")

    # 1. URL / Domain check (starts with http or contains a dot with no @)
    if s.lower().startswith(("http://", "https://")):
        host = (urlparse(s).hostname or "").lower().removeprefix("www.")
        if host and "." in host:
            return "domain", host

    # 2. UPI ID check (user@handle where handle is NOT an email domain with a TLD)
    if "@" in s and " " not in s:
        lower = s.lower()
        handle = lower.split("@", 1)[1]
        if "." not in handle or handle in _UPI_HANDLES:
            return "upi", lower

    # 3. Phone number check (Indian 10-digit mobile or international +XX format)
    digits = re.sub(r"[\s\-\(\)]+", "", s)
    if digits.startswith("+91") and len(digits) == 13 and digits[3:].isdigit():
        return "phone", digits[3:]
    if digits.startswith("91") and len(digits) == 12 and digits[2] in "6789" and digits.isdigit():
        return "phone", digits[2:]
    if digits.startswith("0") and len(digits) == 11 and digits[1] in "6789" and digits.isdigit():
        return "phone", digits[1:]
    if len(digits) == 10 and digits[0] in "6789" and digits.isdigit():
        return "phone", digits
    if digits.startswith("+") and 9 <= len(digits) <= 16 and digits[1:].isdigit():
        return "phone", digits

    # 4. Bare domain fallback (e.g. bijli-bill-update.xyz)
    bare = s.lower().removeprefix("www.").split("/")[0]
    if "." in bare and " " not in bare and "@" not in bare:
        return "domain", bare

    raise ValueError("Enter a valid UPI ID (e.g. name@okhdfcbank), 10-digit phone number, or domain.")


def _risk_from_count(count: int) -> tuple[str, float]:
    if count >= 5:
        return "critical", 0.95
    if count >= 2:
        return "high", 0.80
    return "suspicious", 0.60


def _heuristic_flags(ind_type: str, value: str) -> list[str]:
    flags: list[str] = []
    if ind_type == "upi":
        prefix, _, handle = value.partition("@")
        matched = [w for w in _IMPERSONATION_TERMS if w in prefix]
        if matched:
            flags.append(f"UPI handle impersonates official/utility keywords ({', '.join(matched[:2])})")
        if handle not in _UPI_HANDLES:
            flags.append(f"Unrecognized UPI PSP suffix '@{handle}'")
    elif ind_type == "phone":
        if value.startswith("+") and not value.startswith("+91"):
            flags.append("Foreign country code often abused in fake customs / India Post scams")
    elif ind_type == "domain":
        if value.endswith((".xyz", ".top", ".click", ".online", ".tk", ".ml", ".ga", ".cf")):
            flags.append("High-abuse top-level domain commonly used in phishing campaigns")
        matched = [w for w in _IMPERSONATION_TERMS if w in value]
        if matched and not value.endswith((".gov.in", ".nic.in", ".sbi.co.in", ".onlinesbi.sbi")):
            flags.append(f"Domain impersonates official brand/service ({', '.join(matched[:2])})")
    return flags


def _upsert_indicator(
    db: Session,
    ind_type: str,
    value: str,
    scam_category: str,
    amount_lost: float = 0.0,
    note: str = "",
    reporter_id: str | None = None,
) -> tuple[ScamIndicatorORM, bool]:
    """Insert or update a scam indicator; returns (row, incremented)."""
    now = datetime.now(timezone.utc)
    row = db.query(ScamIndicatorORM).filter(ScamIndicatorORM.value == value).first()
    if row:
        reporters = list(row.reporters or [])
        already_reported = bool(reporter_id and reporter_id in reporters)
        if not already_reported:
            row.report_count += 1
            if amount_lost > 0:
                row.total_reported_loss = round((row.total_reported_loss or 0.0) + amount_lost, 2)
            if reporter_id:
                reporters.append(reporter_id)
                row.reporters = reporters
        row.risk_level, _ = _risk_from_count(row.report_count)
        if note:
            row.last_note = note[:400]
        if scam_category:
            row.scam_category = scam_category[:100]
        row.last_seen = now
        db.commit()
        db.refresh(row)
        return row, not already_reported

    risk_level, _ = _risk_from_count(1)
    row = ScamIndicatorORM(
        id=str(uuid4()),
        indicator_type=ind_type,
        value=value,
        scam_category=(scam_category or "Online Financial Fraud")[:100],
        report_count=1,
        total_reported_loss=round(max(amount_lost, 0.0), 2),
        risk_level=risk_level,
        last_note=(note or "")[:400],
        reporters=[reporter_id] if reporter_id else [],
        first_seen=now,
        last_seen=now,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row, True


def ingest_from_incident_text(
    db: Session,
    description: str,
    category: str = "Online Fraud",
    reporter_id: str | None = None,
) -> int:
    """Auto-extract UPI IDs, suspect phone numbers, and domains from a new incident into the registry."""
    if not description:
        return 0
    amt_match = _RE_AMOUNT.search(description)
    amount = float(amt_match.group(1).replace(",", "")) if amt_match else 0.0
    count = 0

    for raw_upi in set(_RE_UPI.findall(description)):
        handle = raw_upi.lower().split("@", 1)[1]
        if any(handle.endswith(tld) for tld in _EMAIL_TLDS):
            continue
        _upsert_indicator(db, "upi", raw_upi.lower(), category, amount, description[:220], reporter_id)
        count += 1

    for raw_phone in set(_RE_PHONE.findall(description)):
        _upsert_indicator(db, "phone", raw_phone, category, amount, description[:220], reporter_id)
        count += 1

    for raw_url in set(_RE_URL.findall(description)):
        host = (urlparse(raw_url).hostname or "").lower().removeprefix("www.")
        if host and "." in host and not host.endswith(("google.com", "cybercrime.gov.in", "wikipedia.org")):
            _upsert_indicator(db, "domain", host, category, amount, description[:220], reporter_id)
            count += 1

    return count


def seed_scam_registry(db: Session) -> None:
    """Seed realistic anonymized Indian scam indicators on first boot if the registry is empty."""
    if db.query(ScamIndicatorORM).count() > 0:
        return
    now = datetime.now(timezone.utc)
    seeds = [
        ("upi", "electricity.pay@okhdfcbank", "Electricity Bill Disconnection Fraud", 6, 112500.0, "Fake 9:30 PM electricity disconnection SMS demanding immediate UPI transfer."),
        ("upi", "sbi.kycupdate@ybl", "Banking KYC Suspension Scam", 5, 89400.0, "Fraudulent YONO PAN/KYC verification link redirecting to UPI collect request."),
        ("upi", "rbi.verify.cell@oksbi", "Digital Arrest / Police Impersonation", 4, 240000.0, "Caller impersonating CBI/Customs demanding transfer to 'RBI verification account'."),
        ("phone", "9820144719", "Electricity Bill Disconnection Fraud", 7, 134000.0, "Personal mobile number sent in fake electricity officer disconnection SMS."),
        ("phone", "8104599210", "Part-Time YouTube / Telegram Task Scam", 3, 47000.0, "WhatsApp recruiter promising Rs. 5,000/day for liking videos with prepaid deposit."),
        ("domain", "bijli-bill-update.xyz", "Electricity Bill Phishing Portal", 5, 92000.0, "Phishing website harvesting debit card, NetBanking, and UPI details."),
    ]
    for ind_type, val, cat, cnt, loss, note in seeds:
        risk_level, _ = _risk_from_count(cnt)
        db.add(ScamIndicatorORM(
            id=str(uuid4()),
            indicator_type=ind_type,
            value=val,
            scam_category=cat,
            report_count=cnt,
            total_reported_loss=loss,
            risk_level=risk_level,
            last_note=note,
            reporters=[],
            first_seen=now,
            last_seen=now,
        ))
    db.commit()
    logger.info("Seeded %d initial scam registry indicators.", len(seeds))


class ScamReportRequest(BaseModel):
    value: str = Field(..., min_length=4, max_length=255)
    scam_category: str = Field("UPI / Online Financial Fraud", min_length=2, max_length=100)
    amount_lost: float = Field(0.0, ge=0.0, le=100000000.0)
    notes: str = Field("", max_length=400)


@router.get("/lookup")
def lookup_indicator(
    q: str = Query(..., min_length=3, max_length=255, description="UPI ID, phone number, or domain"),
    db: Session = Depends(get_db),
):
    try:
        ind_type, normalized = normalize_indicator(q)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(e))

    row = db.query(ScamIndicatorORM).filter(ScamIndicatorORM.value == normalized).first()
    heur_flags = _heuristic_flags(ind_type, normalized)

    if row:
        risk_level, base_score = _risk_from_count(row.report_count)
        flags = [f"Reported {row.report_count} time(s) for {row.scam_category}"]
        if row.total_reported_loss > 0:
            flags.append(f"Total reported loss: Rs. {int(row.total_reported_loss):,}")
        flags.extend(heur_flags)
        verdict = "malicious" if row.report_count >= 2 else "suspicious"
        return {
            "found": True,
            "indicator_type": row.indicator_type,
            "normalized_value": row.value,
            "verdict": verdict,
            "risk_score": min(base_score + (0.05 if heur_flags else 0.0), 1.0),
            "risk_level": risk_level,
            "report_count": row.report_count,
            "total_reported_loss": row.total_reported_loss,
            "scam_category": row.scam_category,
            "summary": row.last_note or f"Flagged in the community scam registry ({row.report_count} report(s)). Do not transfer money or share OTP/UPI PIN.",
            "flags": flags,
            "first_seen": row.first_seen.isoformat() if row.first_seen else None,
            "last_seen": row.last_seen.isoformat() if row.last_seen else None,
        }

    if heur_flags:
        return {
            "found": False,
            "indicator_type": ind_type,
            "normalized_value": normalized,
            "verdict": "suspicious",
            "risk_score": 0.55,
            "risk_level": "suspicious",
            "report_count": 0,
            "total_reported_loss": 0.0,
            "scam_category": "Unverified / Impersonation Pattern",
            "summary": "Not yet reported in the community registry, but exhibits suspicious impersonation patterns. Verify independently before sending money.",
            "flags": heur_flags,
            "first_seen": None,
            "last_seen": None,
        }

    return {
        "found": False,
        "indicator_type": ind_type,
        "normalized_value": normalized,
        "verdict": "safe",
        "risk_score": 0.05,
        "risk_level": "clean",
        "report_count": 0,
        "total_reported_loss": 0.0,
        "scam_category": "No Reports Found",
        "summary": "No scam reports found for this identifier in the community registry. Still never enter your UPI PIN or scan a QR code to receive money.",
        "flags": [],
        "first_seen": None,
        "last_seen": None,
    }


@router.post("/report", status_code=status.HTTP_201_CREATED)
def report_indicator(
    payload: ScamReportRequest,
    db: Session = Depends(get_db),
    current_user: UserORM = Depends(get_current_user),
):
    try:
        ind_type, normalized = normalize_indicator(payload.value)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(e))

    row, incremented = _upsert_indicator(
        db=db,
        ind_type=ind_type,
        value=normalized,
        scam_category=payload.scam_category,
        amount_lost=payload.amount_lost,
        note=payload.notes,
        reporter_id=current_user.id,
    )

    # Also log to user's scan history so dashboard activity reflects the contribution
    db.add(ScanRecordORM(
        user_id=current_user.id,
        scan_type=ind_type,
        target=normalized,
        verdict="malicious" if row.report_count >= 2 else "suspicious",
        risk_score=_risk_from_count(row.report_count)[1],
        summary=f"Reported to Community Scam Registry ({row.scam_category})",
        flags=[row.scam_category],
        created_at=datetime.now(timezone.utc),
    ))
    db.commit()

    return {
        "message": "Indicator reported to Community Scam Registry." if incremented else "You already reported this indicator; details updated.",
        "incremented": incremented,
        "indicator_type": row.indicator_type,
        "normalized_value": row.value,
        "report_count": row.report_count,
        "total_reported_loss": row.total_reported_loss,
        "risk_level": row.risk_level,
    }


@router.get("/trending")
def get_trending_scams(limit: int = Query(8, ge=1, le=25), db: Session = Depends(get_db)):
    rows = (
        db.query(ScamIndicatorORM)
        .order_by(desc(ScamIndicatorORM.report_count), desc(ScamIndicatorORM.last_seen))
        .limit(limit)
        .all()
    )
    return {
        "total": db.query(ScamIndicatorORM).count(),
        "items": [
            {
                "id": r.id,
                "indicator_type": r.indicator_type,
                "value": r.value,
                "scam_category": r.scam_category,
                "report_count": r.report_count,
                "total_reported_loss": r.total_reported_loss,
                "risk_level": r.risk_level,
                "last_note": r.last_note,
                "last_seen": r.last_seen.isoformat() if r.last_seen else None,
            }
            for r in rows
        ],
    }
