"""Antrean ORM Model for SIMRS-IBUNDA."""

import enum
from datetime import datetime
from typing import TYPE_CHECKING, Optional
from sqlalchemy import (
    BigInteger,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    SmallInteger,
    String,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base

if TYPE_CHECKING:
    from app.models.kunjungan import Kunjungan


class StatusPanggilanEnum(str, enum.Enum):
    BELUM = "BELUM"
    PANGGIL_LOKET = "PANGGIL_LOKET"
    PANGGIL_POLI = "PANGGIL_POLI"
    SEDANG_DILAYANI = "SEDANG_DILAYANI"
    LEWAT = "LEWAT"
    SELESAI = "SELESAI"


class Antrean(Base):
    """
    Antrean Pasien Realtime & Display Smart TV.
    Maintains calling state, clinic prefix, queue sequences, and call counts.
    """

    __tablename__ = "antrean"

    id: Mapped[int] = mapped_column(
        BigInteger().with_variant(Integer, "sqlite"),
        primary_key=True,
        autoincrement=True,
    )
    kunjungan_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("kunjungan.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    kode_awalan: Mapped[str] = mapped_column(
        String(2), nullable=False, comment="A: Obgyn, B: Anak, C: Umum, D: Bedah, G: IGD"
    )
    nomor_urut: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    nomor_lengkap: Mapped[str] = mapped_column(
        String(10), nullable=False, comment="Contoh: A-012"
    )
    status_panggilan: Mapped[StatusPanggilanEnum] = mapped_column(
        Enum(
            StatusPanggilanEnum,
            values_callable=lambda obj: [e.value for e in obj],
            name="status_panggilan_enum",
        ),
        default=StatusPanggilanEnum.BELUM,
        nullable=False,
    )
    waktu_panggil: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    counter_panggilan: Mapped[int] = mapped_column(SmallInteger, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.now(), nullable=False
    )

    # Relationships
    kunjungan: Mapped["Kunjungan"] = relationship("Kunjungan", back_populates="antrean")

    __table_args__ = (
        Index("idx_antrean_hari_ini", "created_at", "status_panggilan"),
        {
            "mysql_engine": "InnoDB",
            "mysql_charset": "utf8mb4",
        },
    )
