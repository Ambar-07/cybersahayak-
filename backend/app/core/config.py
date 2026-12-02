"""
CyberSahayak - Core Configuration
Centralised settings loaded from environment variables.
"""
from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    # ── Application ─────────────────────────────────────────────
    APP_NAME: str = "CyberSahayak"
    APP_VERSION: str = "0.1.0"
    APP_DESCRIPTION: str = (
        "AI-powered Cyber Threat Intelligence & Incident Response Platform"
    )
    DEBUG: bool = False

    # ── Server ───────────────────────────────────────────────────
    HOST: str = "0.0.0.0"
    PORT: int = 8000

    # ── Database ─────────────────────────────────────────────────
    DATABASE_URL: str = "postgresql://user:password@db:5432/cybersahayak"

    # ── CORS ─────────────────────────────────────────────────────
    ALLOWED_ORIGINS: list[str] = ["*"]

    # ── Authentication ───────────────────────────────────────────
    JWT_SECRET: str = "super-secret-key-change-in-production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # ── Integrations ─────────────────────────────────────────────
    VIRUSTOTAL_API_KEY: str | None = None
    GOOGLE_SAFE_BROWSING_API_KEY: str | None = None
    
    # ── AI / LLM ─────────────────────────────────────────────────
    OLLAMA_API_KEY: str | None = None
    OLLAMA_API_BASE: str | None = None
    OLLAMA_MODEL: str = "gemma:2b"

    # ── Email / SMTP ─────────────────────────────────────────────
    SMTP_SERVER: str | None = None
    SMTP_PORT: int = 587
    SMTP_USER: str | None = None
    SMTP_PASSWORD: str | None = None
    FROM_EMAIL: str = "noreply@cybersahayak.com"

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"


@lru_cache
def get_settings() -> Settings:
    """Return a cached singleton of application settings."""
    return Settings()
