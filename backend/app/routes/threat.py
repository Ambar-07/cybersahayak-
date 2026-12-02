"""
CyberSahayak - Threat Detection Routes
Thin HTTP layer — delegates all logic to threat_service and records authenticated scans.
"""
import logging
from datetime import datetime, timezone
from typing import Optional
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.auth import get_current_user, get_optional_current_user
from app.models.orm import UserORM, ScanRecordORM
from app.models.threat import (
    URLScanRequest, URLScanResponse,
    PhishingAnalysisRequest, PhishingAnalysisResponse,
    FileHashRequest, FileHashResponse,
)
from app.services import threat_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/threat", tags=["Threat Detection"])


def _persist_scan(
    db: Session,
    user: Optional[UserORM],
    scan_type: str,
    target: str,
    verdict: str,
    risk_score: float,
    summary: str = "",
    flags: list = None
):
    """Safely records a scan in the database if user is authenticated."""
    if not user:
        return
    try:
        verdict_str = verdict.value if hasattr(verdict, "value") else str(verdict).lower()
        if "." in verdict_str:
            verdict_str = verdict_str.split(".")[-1]

        record = ScanRecordORM(
            id=str(uuid4()),
            user_id=user.id,
            scan_type=scan_type,
            target=target[:500],
            verdict=verdict_str,
            risk_score=float(risk_score or 0.0),
            summary=summary[:1000] if summary else "",
            flags=flags or [],
            created_at=datetime.now(timezone.utc),
        )
        db.add(record)
        db.commit()
    except Exception as exc:
        logger.warning("Could not persist scan record: %s", exc)
        db.rollback()


@router.post(
    "/url",
    response_model=URLScanResponse,
    status_code=status.HTTP_200_OK,
    summary="Scan a URL for threats",
    description=(
        "Heuristically analyses a URL for phishing, malware-distribution, "
        "and other threat indicators. Returns a threat level and list of "
        "indicators found."
    ),
)
async def scan_url(
    payload: URLScanRequest,
    db: Session = Depends(get_db),
    current_user: Optional[UserORM] = Depends(get_optional_current_user),
) -> URLScanResponse:
    """Submit a URL for threat analysis."""
    try:
        result = await threat_service.analyse_url(payload.url, db=db)
        _persist_scan(
            db=db,
            user=current_user,
            scan_type="url",
            target=payload.url,
            verdict=result.get("verdict", "safe"),
            risk_score=result.get("risk_score", 0.0),
            summary=result.get("summary", ""),
            flags=result.get("flags", []),
        )
        return URLScanResponse(**result)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"URL analysis failed: {exc}",
        ) from exc


@router.post(
    "/phishing",
    response_model=PhishingAnalysisResponse,
    status_code=status.HTTP_200_OK,
    summary="Analyse text for phishing indicators",
    description=(
        "Scans a block of text (email body, SMS, message) for social "
        "engineering and phishing patterns."
    ),
)
async def analyse_phishing(
    payload: PhishingAnalysisRequest,
    db: Session = Depends(get_db),
    current_user: Optional[UserORM] = Depends(get_optional_current_user),
) -> PhishingAnalysisResponse:
    """Submit text for phishing analysis."""
    try:
        result = threat_service.analyse_phishing_text(payload.text)
        verdict = result.get("verdict", result.get("threat_level", "safe"))
        score = result.get("score", 0.0)
        _persist_scan(
            db=db,
            user=current_user,
            scan_type="message",
            target=payload.text[:120],
            verdict=verdict,
            risk_score=score,
            summary=result.get("summary", ""),
            flags=result.get("indicators", []),
        )
        return PhishingAnalysisResponse(**result)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Phishing analysis failed: {exc}",
        ) from exc


@router.post(
    "/hash",
    response_model=FileHashResponse,
    status_code=status.HTTP_200_OK,
    summary="Check a file hash against threat database",
    description=(
        "Looks up an MD5 / SHA-1 / SHA-256 / SHA-512 hash against the "
        "local known-malware database. Returns malware family if matched."
    ),
)
async def check_hash(
    payload: FileHashRequest,
    db: Session = Depends(get_db),
    current_user: Optional[UserORM] = Depends(get_optional_current_user),
) -> FileHashResponse:
    """Submit a file hash for threat lookup."""
    try:
        result = await threat_service.analyse_file_hash(payload.hash_value, payload.hash_type)
        is_mal = bool(result.get("known_malware"))
        verdict = result.get("verdict", "malicious" if is_mal else "safe")
        score = 1.0 if is_mal else 0.0
        flags = [result.get("family")] if result.get("family") else []
        _persist_scan(
            db=db,
            user=current_user,
            scan_type="file_hash",
            target=f"{payload.hash_type}:{payload.hash_value}",
            verdict=verdict,
            risk_score=score,
            summary=result.get("summary", ""),
            flags=flags,
        )
        return FileHashResponse(**result)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Hash analysis failed: {exc}",
        ) from exc


@router.get(
    "/history",
    status_code=status.HTTP_200_OK,
    summary="Get user threat scan history",
)
async def get_scan_history(
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user: UserORM = Depends(get_current_user),
):
    """Retrieve history of scans executed by the authenticated user."""
    records = (
        db.query(ScanRecordORM)
        .filter(ScanRecordORM.user_id == current_user.id)
        .order_by(ScanRecordORM.created_at.desc())
        .limit(limit)
        .all()
    )
    return [
        {
            "id": r.id,
            "scan_type": r.scan_type,
            "target": r.target,
            "verdict": r.verdict,
            "risk_score": r.risk_score,
            "summary": r.summary,
            "flags": r.flags,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in records
    ]

