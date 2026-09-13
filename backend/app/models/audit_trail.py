"""Immutable Audit Trail ORM Model for SIMRS-IBUNDA."""

from datetime import datetime
from typing import Any, Dict, Optional
from sqlalchemy import (
    CHAR,
    JSON,
    BigInteger,
    DateTime,
    Index,
    Integer,
    String,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


class AuditTrail(Base):
    """
    Jejak Audit Nir-Manipulasi (Immutable Cryptographic Audit Trail).
    Logs mutations on patient and clinical data with SHA-256 hash chaining.
    """

    __tablename__ = "audit_trail"

    id: Mapped[int] = mapped_column(
        BigInteger().with_variant(Integer, "sqlite"),
        primary_key=True,
        autoincrement=True,
    )
    user_id: Mapped[int] = mapped_column(Integer, nullable=False)
    ip_address: Mapped[str] = mapped_column(String(45), nullable=False)
    aksi: Mapped[str] = mapped_column(String(50), nullable=False)
    tabel_terdampak: Mapped[str] = mapped_column(String(50), nullable=False)
    record_id: Mapped[int] = mapped_column(BigInteger, nullable=False)
    payload_before: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON, nullable=True)
    payload_after: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON, nullable=True)
    previous_hash: Mapped[str] = mapped_column(CHAR(64), nullable=False)
    current_hash: Mapped[str] = mapped_column(CHAR(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.now(), nullable=False
    )

    __table_args__ = (
        Index("idx_actor_time", "user_id", "created_at"),
        {
            "mysql_engine": "InnoDB",
            "mysql_charset": "utf8mb4",
        },
    )
