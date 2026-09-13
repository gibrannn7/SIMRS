"""Kunjungan ORM Model for SIMRS-IBUNDA."""

import enum
from datetime import datetime
from typing import TYPE_CHECKING, List, Optional
from sqlalchemy import (
    BigInteger,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    String,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base

if TYPE_CHECKING:
    from app.models.antrean import Antrean
    from app.models.dokter import Dokter
    from app.models.pasien import Pasien
    from app.models.poli import Poli
    from app.models.rekam_medis import RekamMedis
    from app.models.resep import ResepObat


class PenjaminEnum(str, enum.Enum):
    UMUM = "UMUM"
    BPJS = "BPJS"
    ASURANSI_SWASTA = "ASURANSI_SWASTA"


class StatusKunjunganEnum(str, enum.Enum):
    MENUNGGU_TRIAGE = "MENUNGGU_TRIAGE"
    MENUNGGU_DOKTER = "MENUNGGU_DOKTER"
    DIPERIKSA = "DIPERIKSA"
    FARMASI = "FARMASI"
    KASIR = "KASIR"
    SELESAI = "SELESAI"
    BATAL = "BATAL"


class Kunjungan(Base):
    """
    Kunjungan dan Admisi Pasien.
    Tracks patient encounters from triage, doctor examination, pharmacy, to cashier.
    """

    __tablename__ = "kunjungan"

    id: Mapped[int] = mapped_column(
        BigInteger().with_variant(Integer, "sqlite"),
        primary_key=True,
        autoincrement=True,
    )
    nomor_registrasi: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)
    pasien_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("pasien.id"), nullable=False)
    poli_id: Mapped[int] = mapped_column(Integer, ForeignKey("poli.id"), nullable=False)
    dokter_id: Mapped[int] = mapped_column(Integer, ForeignKey("dokter.id"), nullable=False)
    penjamin: Mapped[PenjaminEnum] = mapped_column(
        Enum(PenjaminEnum, values_callable=lambda obj: [e.value for e in obj], name="penjamin_enum"),
        default=PenjaminEnum.UMUM,
        nullable=False,
    )
    nomor_sep: Mapped[Optional[str]] = mapped_column(
        String(50), nullable=True, comment="Diisi jika penjamin BPJS"
    )
    status_kunjungan: Mapped[StatusKunjunganEnum] = mapped_column(
        Enum(
            StatusKunjunganEnum,
            values_callable=lambda obj: [e.value for e in obj],
            name="status_kunjungan_enum",
        ),
        default=StatusKunjunganEnum.MENUNGGU_TRIAGE,
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.now(), nullable=False
    )

    # Relationships
    pasien: Mapped["Pasien"] = relationship("Pasien", back_populates="kunjungans")
    poli: Mapped["Poli"] = relationship("Poli", back_populates="kunjungans")
    dokter: Mapped["Dokter"] = relationship("Dokter", back_populates="kunjungans")
    antrean: Mapped[Optional["Antrean"]] = relationship(
        "Antrean", back_populates="kunjungan", uselist=False, cascade="all, delete-orphan"
    )
    rekam_medis: Mapped[Optional["RekamMedis"]] = relationship(
        "RekamMedis", back_populates="kunjungan", uselist=False, cascade="all, delete-orphan"
    )
    resep_list: Mapped[List["ResepObat"]] = relationship(
        "ResepObat", back_populates="kunjungan", cascade="all, delete-orphan"
    )

    __table_args__ = (
        Index("idx_tgl_status", "created_at", "status_kunjungan"),
        {
            "mysql_engine": "InnoDB",
            "mysql_charset": "utf8mb4",
        },
    )
