from functools import lru_cache
from typing import Annotated

from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "Garuda Cerdas TKA API"
    APP_ENV: str = "development"
    API_V1_PREFIX: str = "/api/v1"
    DATABASE_URL: str = "postgresql+psycopg://postgres:postgres@db:5432/garuda_cerdas"
    CORS_ORIGINS: Annotated[list[str], NoDecode] = [
        "http://localhost:3000",
        "http://localhost:3005",
    ]

    JWT_SECRET_KEY: str = "change-me-in-production-garuda-cerdas-secret"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days
    AUTO_SEED: bool = True

    # Modul 01 Registrasi policy knobs (GC-01 FTS v0.2)
    MINOR_CONSENT_AGE_THRESHOLD: int = 18
    EMAIL_VERIFY_TOKEN_TTL_MINUTES: int = 30
    GUARDIAN_INVITE_TOKEN_TTL_HOURS: int = 72
    CURRENT_TERMS_VERSION: str = "TERMS-v1.0-2026"
    CURRENT_CORE_CONSENT_VERSION: str = "CORE-v1.0-2026"
    FRONTEND_BASE_URL: str = "http://localhost:3005"

    # Modul 02 Authentication & Access Management policy knobs (GC-02 Section 10)
    SESSION_COOKIE_NAME: str = "gc_session"
    CSRF_COOKIE_NAME: str = "gc_csrf"
    SESSION_IDLE_MINUTES: int = 30
    SESSION_ABSOLUTE_HOURS: int = 12
    REMEMBER_ME_IDLE_HOURS: int = 24
    REMEMBER_ME_ABSOLUTE_DAYS: int = 7
    ADMIN_SESSION_IDLE_MINUTES: int = 15
    ADMIN_SESSION_ABSOLUTE_HOURS: int = 8
    PASSWORD_RESET_TOKEN_TTL_MINUTES: int = 30
    LOGIN_MAX_ATTEMPTS: int = 5
    LOGIN_WINDOW_MINUTES: int = 15
    REQUIRE_ADMIN_MFA: bool = False

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: str | list[str]) -> list[str]:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
