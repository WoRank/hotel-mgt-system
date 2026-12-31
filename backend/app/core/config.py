from functools import lru_cache
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+asyncpg://hms:hms@localhost:5432/hms"
    jwt_secret: str = "change-me-in-production"
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 15
    refresh_token_days: int = 7
    environment: str = "development"
    cors_origins: str = "http://localhost:5173"

    @field_validator("database_url", mode="before")
    @classmethod
    def _normalize_db_url(cls, v: str) -> str:
        if not v:
            return v
        # Force asyncpg driver
        if v.startswith("postgresql://"):
            v = "postgresql+asyncpg://" + v[len("postgresql://"):]
        elif v.startswith("postgres://"):
            v = "postgresql+asyncpg://" + v[len("postgres://"):]

        # Strip libpq-only query params asyncpg rejects
        parts = urlsplit(v)
        drop = {"sslmode", "channel_binding", "options", "target_session_attrs"}
        kept = [(k, val) for k, val in parse_qsl(parts.query, keep_blank_values=True)
                if k not in drop]
        v = urlunsplit((parts.scheme, parts.netloc, parts.path,
                        urlencode(kept), parts.fragment))
        return v

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()