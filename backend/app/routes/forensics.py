"""
CyberSahayak - Digital Forensics Routes  (DB-injected)
Added `db: Session = Depends(get_db)` to all endpoints.
Response shapes are completely unchanged.
"""
from uuid import UUID

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.forensics import (
    ArtifactListResponse,
    ForensicReport,
    HashSet,
    TimelineManualEntryRequest,
    TimelineResponse,
)
from app.services import forensics_service

router = APIRouter(prefix="/api/v1/forensics", tags=["Digital Forensics"])

MAX_FILE_SIZE = 50 * 1024 * 1024


async def _read_upload(file: UploadFile) -> tuple[bytes, str]:
    data = await file.read()
    if len(data) > MAX_FILE_SIZE:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail=f"File exceeds {MAX_FILE_SIZE//(1024*1024)} MB limit.")
    if not data:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")
    return data, file.filename or "unknown"


@router.post("/analyse", response_model=ForensicReport, status_code=status.HTTP_200_OK,
             summary="Full forensic analysis of an uploaded file")
async def analyse_file(file: UploadFile = File(...), db: Session = Depends(get_db)) -> ForensicReport:
    data, filename = await _read_upload(file)
    return await forensics_service.analyse_file(data, filename, db)


@router.post("/hash", response_model=HashSet, status_code=status.HTTP_200_OK,
             summary="Compute file hashes (MD5 / SHA-1 / SHA-256 / SHA-512)")
async def compute_hash(file: UploadFile = File(...), db: Session = Depends(get_db)) -> HashSet:
    data, filename = await _read_upload(file)
    return forensics_service.hash_only(data, filename, db)


@router.get("/report/{report_id}", response_model=ForensicReport, summary="Retrieve a forensic report by ID")
async def get_report(report_id: UUID, db: Session = Depends(get_db)) -> ForensicReport:
    report = forensics_service.get_report(report_id, db)
    if not report:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Report '{report_id}' not found.")
    return report


@router.get("/artifacts", response_model=ArtifactListResponse, summary="List all analysed artifacts")
async def list_artifacts(db: Session = Depends(get_db)) -> ArtifactListResponse:
    artifacts = forensics_service.list_artifacts(db)
    return ArtifactListResponse(total=len(artifacts), artifacts=artifacts)


@router.get("/timeline", response_model=TimelineResponse, summary="Get the forensic event timeline")
async def get_timeline(db: Session = Depends(get_db)) -> TimelineResponse:
    events = forensics_service.get_timeline(db)
    return TimelineResponse(total=len(events), events=events)


@router.post("/timeline", response_model=TimelineResponse, status_code=status.HTTP_201_CREATED,
             summary="Add a manual event to the forensic timeline")
async def add_timeline_event(payload: TimelineManualEntryRequest, db: Session = Depends(get_db)) -> TimelineResponse:
    forensics_service.add_manual_timeline_event(payload, db)
    events = forensics_service.get_timeline(db)
    return TimelineResponse(total=len(events), events=events)
