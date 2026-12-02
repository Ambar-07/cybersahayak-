"""
CyberSahayak - Health Routes
Provides liveness and readiness probes for the service.
"""
from fastapi import APIRouter
from pydantic import BaseModel
from datetime import datetime, timezone

from app.core.config import get_settings

router = APIRouter(prefix="/health", tags=["Health"])


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str
    timestamp: str


class ReadinessResponse(BaseModel):
    status: str
    checks: dict[str, str]


@router.get(
    "",
    response_model=HealthResponse,
    summary="Liveness check",
    description="Returns 200 OK when the service is alive.",
)
async def health_check() -> HealthResponse:
    """Liveness probe — confirms the API process is running."""
    settings = get_settings()
    return HealthResponse(
        status="ok",
        service=settings.APP_NAME,
        version=settings.APP_VERSION,
        timestamp=datetime.now(timezone.utc).isoformat(),
    )


@router.get(
    "/ready",
    response_model=ReadinessResponse,
    summary="Readiness check",
    description="Returns component-level readiness status.",
)
async def readiness_check() -> ReadinessResponse:
    """
    Readiness probe — confirms the service is ready to handle traffic.
    Extend the 'checks' dict as new dependencies (DB, Redis, etc.) are added.
    """
    checks: dict[str, str] = {
        "api": "ok",
        # Future: "database": db_status(), "cache": cache_status()
    }
    overall = "ok" if all(v == "ok" for v in checks.values()) else "degraded"
    return ReadinessResponse(status=overall, checks=checks)
