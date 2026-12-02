from fastapi import APIRouter, Depends
from typing import List, Dict, Any
from app.services.advisory_service import advisory_service

router = APIRouter(prefix="/api/v1/advisories", tags=["advisories"])

@router.get("/")
async def get_advisories(language: str = "en", refresh: bool = False) -> List[Dict[str, Any]]:
    """
    Returns a list of recent government cyber advisories (live CERT-In or rotating curated fallback).
    """
    advisories = await advisory_service.get_simplified_advisories(language, refresh=refresh)
    return advisories
