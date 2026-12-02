"""
CyberSahayak - Application Entry Point
"""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.core.database import Base, engine, SessionLocal
from app.models import orm as _orm_models  # noqa: F401
from app.routes import health, threat, incident, forensics, report, auth, analytics, chat, game, advisories, scam_registry

# ── Logging ─────────────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
)
logger = logging.getLogger(__name__)

settings = get_settings()


# ── Lifespan (startup / shutdown hooks) ─────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("%s v%s starting up...", settings.APP_NAME, settings.APP_VERSION)
    # Create all database tables (no-op if they already exist)
    Base.metadata.create_all(bind=engine)
    logger.info("Database tables verified/created.")
    
    with SessionLocal() as db:
        scam_registry.seed_scam_registry(db)

    yield
    logger.info("%s shutting down.", settings.APP_NAME)


# ── App factory ──────────────────────────────────────────────────────────────
def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.APP_NAME,
        version=settings.APP_VERSION,
        description=settings.APP_DESCRIPTION,
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
        lifespan=lifespan,
    )

    # CORS
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.ALLOWED_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # ── Routers ──────────────────────────────────────────────
    app.include_router(health.router)
    app.include_router(auth.router)       # Authentication
    app.include_router(threat.router)     # Step 2: Threat Detection
    app.include_router(incident.router)   # Step 3: Incident Response
    app.include_router(forensics.router)  # Step 4: Digital Forensics
    app.include_router(report.router)     # Step 5: Reporting
    app.include_router(analytics.router)  # Dashboard Analytics
    app.include_router(chat.router)       # AI Chatbot
    app.include_router(advisories.router) # CERT-In Advisories
    app.include_router(scam_registry.router) # Community UPI/Phone Scam Registry
    app.include_router(game.router, prefix="/api/game", tags=["game"])

    return app


app = create_app()
