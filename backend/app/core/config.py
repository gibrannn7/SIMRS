"""Application configuration and environment settings management using Pydantic Settings."""

from pathlib import Path
from typing import Optional
from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Determine backend base directory and default .env location
BASE_DIR = Path(__file__).resolve().parent.parent.parent
ENV_FILE = BASE_DIR / ".env"


class Settings(BaseSettings):
    """
    Application settings schema.
    Loads and validates environment variables from backend/.env or system environment.
    """

    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE) if ENV_FILE.exists() else ".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=True,
    )

    # Server & App Config
    APP_ENV: str = Field(default="development", description="Application execution environment")
    APP_NAME: str = Field(default="SIMRS RSU Ibunda", description="Application service name")
    APP_PORT: int = Field(default=8000, description="Service listen port")
    SECRET_KEY: str = Field(..., description="JWT signing secret key")
    ALGORITHM: str = Field(default="HS256", description="JWT cryptographic signing algorithm")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = Field(
        default=480, description="Access token expiration in minutes (8 hours shift)"
    )

    # Database Config (MySQL 8.4)
    DB_HOST: str = Field(default="127.0.0.1", description="MySQL server hostname or IP")
    DB_PORT: int = Field(default=3306, description="MySQL server port")
    DB_USER: str = Field(default="root", description="MySQL database username")
    DB_PASSWORD: str = Field(default="", description="MySQL database user password")
    DB_NAME: str = Field(default="simrs_ibunda", description="MySQL database name")

    # Cache & Realtime PubSub (Redis 7)
    REDIS_HOST: str = Field(default="127.0.0.1", description="Redis server host")
    REDIS_PORT: int = Field(default=6379, description="Redis server port")
    REDIS_PASSWORD: Optional[str] = Field(default=None, description="Redis server auth password")

    # Column-Level Encryption (CLE AES-256-GCM)
    DATA_ENCRYPTION_KEY: str = Field(
        ..., description="32-byte secret key for patient sensitive data encryption"
    )

    # SATUSEHAT Kemenkes Integration
    SATUSEHAT_ENV: str = Field(default="sandbox", description="Target SATUSEHAT environment")
    SATUSEHAT_AUTH_URL: str = Field(
        default="https://api-satusehat-stg.dto.kemkes.go.id/oauth2/v1",
        description="OAuth2 token endpoint for SATUSEHAT",
    )
    SATUSEHAT_FHIR_URL: str = Field(
        default="https://api-satusehat-stg.dto.kemkes.go.id/fhir-r4/v1",
        description="FHIR R4 base resource URL for SATUSEHAT",
    )
    SATUSEHAT_ORGANIZATION_ID: str = Field(
        default="", description="Hospital Organization ID assigned by SATUSEHAT"
    )
    SATUSEHAT_CLIENT_ID: str = Field(default="", description="OAuth2 Client ID for SATUSEHAT")
    SATUSEHAT_CLIENT_SECRET: str = Field(
        default="", description="OAuth2 Client Secret for SATUSEHAT"
    )

    @field_validator("DATA_ENCRYPTION_KEY")
    @classmethod
    def validate_encryption_key(cls, v: str) -> str:
        raw_len = len(v.encode("utf-8"))
        if raw_len == 32:
            return v
        if len(v) == 64:
            try:
                bytes.fromhex(v)
                return v
            except ValueError:
                pass
        raise ValueError(
            f"DATA_ENCRYPTION_KEY must be exactly 32 bytes or 64 hex characters (got {raw_len} bytes)"
        )

    @property
    def ASYNC_DATABASE_URL(self) -> str:
        """Constructs asynchronous SQLAlchemy connection URL using aiomysql driver."""
        auth = f"{self.DB_USER}:{self.DB_PASSWORD}" if self.DB_PASSWORD else self.DB_USER
        return f"mysql+aiomysql://{auth}@{self.DB_HOST}:{self.DB_PORT}/{self.DB_NAME}?charset=utf8mb4"

    @property
    def REDIS_URL(self) -> str:
        """Constructs Redis connection URL with optional password."""
        if self.REDIS_PASSWORD and self.REDIS_PASSWORD.strip():
            return f"redis://:{self.REDIS_PASSWORD}@{self.REDIS_HOST}:{self.REDIS_PORT}/0"
        return f"redis://{self.REDIS_HOST}:{self.REDIS_PORT}/0"


settings = Settings()
