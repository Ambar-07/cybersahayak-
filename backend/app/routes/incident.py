"""
CyberSahayak - Incident Response Routes  (DB-injected)
Added `db: Session = Depends(get_db)` to all endpoints.
Response shapes are completely unchanged.
"""
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import PlainTextResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.auth import get_current_user
from app.models.orm import UserORM
from app.models.incident import (
    IncidentCreateRequest,
    IncidentListResponse,
    IncidentResponse,
    IncidentType,
    IncidentUpdateRequest,
    PlaybookResponse,
    TriageRequest,
    TriageResponse,
)
from app.services import incident_service

router = APIRouter(prefix="/api/v1/incident", tags=["Incident Response"])


@router.post("", response_model=IncidentResponse, status_code=status.HTTP_201_CREATED,
             summary="Create a new incident")
async def create_incident(payload: IncidentCreateRequest, db: Session = Depends(get_db), current_user: UserORM = Depends(get_current_user)) -> IncidentResponse:
    return incident_service.create_incident(payload, db)


@router.get("", response_model=IncidentListResponse, summary="List all incidents")
async def list_incidents(db: Session = Depends(get_db)) -> IncidentListResponse:
    incidents = incident_service.list_incidents(db)
    return IncidentListResponse(total=len(incidents), incidents=incidents)


@router.get("/{incident_id}", response_model=IncidentResponse, summary="Get incident by ID")
async def get_incident(incident_id: UUID, db: Session = Depends(get_db)) -> IncidentResponse:
    incident = incident_service.get_incident(incident_id, db)
    if not incident:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Incident '{incident_id}' not found.")
    return incident


@router.patch("/{incident_id}", response_model=IncidentResponse, summary="Update incident status or severity")
async def update_incident(incident_id: UUID, payload: IncidentUpdateRequest, db: Session = Depends(get_db), current_user: UserORM = Depends(get_current_user)) -> IncidentResponse:
    incident = incident_service.update_incident(incident_id, payload, db)
    if not incident:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Incident '{incident_id}' not found.")
    return incident


@router.post("/triage", response_model=TriageResponse, summary="Triage an incident description")
async def triage_incident(payload: TriageRequest) -> TriageResponse:
    # Triage is stateless — no DB needed
    return incident_service.triage_incident(payload)


@router.get("/playbook/{incident_type}", response_model=PlaybookResponse, summary="Get response playbook")
async def get_playbook(incident_type: IncidentType) -> PlaybookResponse:
    # Playbooks are in-memory constants — no DB needed
    return incident_service.get_playbook(incident_type)
@router.get("/{incident_id}/export/nccrp", response_class=PlainTextResponse, summary="Export NCCRP Complaint Dossier Markdown")
async def export_nccrp(incident_id: UUID, db: Session = Depends(get_db)) -> str:
    md = incident_service.export_nccrp_dossier(incident_id, db)
    if md is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Incident '{incident_id}' not found.")
    return md
