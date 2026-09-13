"""Farmasi dan Resep Elektronik ORM Models for SIMRS-IBUNDA."""

import enum
from datetime import datetime
from typing import TYPE_CHECKING, List
from sqlalchemy import (
    BigInteger,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    SmallInteger,
    String,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base

if TYPE_CHECKING:
    from app.models.dokter import Dokter
    from app.models.kunjungan import Kunjungan


class StatusResepEnum(str, enum.Enum):
    MENUNGGU_VERIFIKASI = "MENUNGGU_VERIFIKASI"
    DIRACIK = "DIRACIK"
    SIAP_DIAMBIL = "SIAP_DIAMBIL"
    SELESAI = "SELESAI"


class BentukSediaanEnum(str, enum.Enum):
    TABLET = "TABLET"
    SIRUP = "SIRUP"
    INJEKSI = "INJEKSI"
    SALEP = "SALEP"
    KAPSUL = "KAPSUL"


class ResepObat(Base):
    """
    Header Resep Obat Elektronik.
    Tracks prescription validation status from doctor to pharmacy dispensing.
    """

    __tablename__ = "resep_obat"

    id: Mapped[int] = mapped_column(
        BigInteger().with_variant(Integer, "sqlite"),
        primary_key=True,
        autoincrement=True,
    )
    kunjungan_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("kunjungan.id"), nullable=False
    )
    dokter_id: Mapped[int] = mapped_column(Integer, ForeignKey("dokter.id"), nullable=False)
    nomor_resep: Mapped[str] = mapped_column(String(25), unique=True, nullable=False)
    status_resep: Mapped[StatusResepEnum] = mapped_column(
        Enum(
            StatusResepEnum,
            values_callable=lambda obj: [e.value for e in obj],
            name="status_resep_enum",
        ),
        default=StatusResepEnum.MENUNGGU_VERIFIKASI,
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.now(), nullable=False
    )

    # Relationships
    kunjungan: Mapped["Kunjungan"] = relationship("Kunjungan", back_populates="resep_list")
    dokter: Mapped["Dokter"] = relationship("Dokter", back_populates="resep_list")
    details: Mapped[List["ResepDetail"]] = relationship(
        "ResepDetail", back_populates="resep", cascade="all, delete-orphan"
    )

    __table_args__ = (
        {
            "mysql_engine": "InnoDB",
            "mysql_charset": "utf8mb4",
        },
    )


class ResepDetail(Base):
    """
    Rincian Item Resep Obat.
    Specifies medication name, dosage form, quantity, directions, and iteration count.
    """

    __tablename__ = "resep_detail"

    id: Mapped[int] = mapped_column(
        BigInteger().with_variant(Integer, "sqlite"),
        primary_key=True,
        autoincrement=True,
    )
    resep_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("resep_obat.id", ondelete="CASCADE"), nullable=False
    )
    nama_obat: Mapped[str] = mapped_column(String(150), nullable=False)
    bentuk_sediaan: Mapped[BentukSediaanEnum] = mapped_column(
        Enum(
            BentukSediaanEnum,
            values_callable=lambda obj: [e.value for e in obj],
            name="bentuk_sediaan_enum",
        ),
        nullable=False,
    )
    jumlah: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    aturan_pakai: Mapped[str] = mapped_column(
        String(100), nullable=False, comment="Contoh: 3x1 hari setelah makan"
    )
    iterasi: Mapped[int] = mapped_column(SmallInteger, default=0, nullable=False)

    # Relationships
    resep: Mapped["ResepObat"] = relationship("ResepObat", back_populates="details")

    __table_args__ = (
        {
            "mysql_engine": "InnoDB",
            "mysql_charset": "utf8mb4",
        },
    )
