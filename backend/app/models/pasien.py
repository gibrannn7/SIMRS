"""Pasien ORM Model for SIMRS-IBUNDA."""

import enum
from datetime import date, datetime
from typing import TYPE_CHECKING, List, Optional
from sqlalchemy import (
    CHAR,
    BigInteger,
    Date,
    DateTime,
    Enum,
    Index,
    Integer,
    String,
    Text,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base
from app.models.custom_types import EncryptedString

if TYPE_CHECKING:
    from app.models.kunjungan import Kunjungan


class JenisKelaminEnum(str, enum.Enum):
    L = "L"
    P = "P"


class GolonganDarahEnum(str, enum.Enum):
    A = "A"
    B = "B"
    AB = "AB"
    O = "O"
    TIDAK_TAHU = "TIDAK_TAHU"


class Pasien(Base):
    """
    Master Pasien entity.
    Stores personal and demographic data.
    Sensitive columns (NIK, No BPJS) are encrypted via AES-256-GCM.
    Deterministic hashes (SHA-256) are indexed for instant search.
    """

    __tablename__ = "pasien"

    id: Mapped[int] = mapped_column(
        BigInteger().with_variant(Integer, "sqlite"),
        primary_key=True,
        autoincrement=True,
    )
    nomor_rm: Mapped[str] = mapped_column(String(12), unique=True, nullable=False, comment="Format: YYMMDD-XXXX")
    nik_encrypted: Mapped[str] = mapped_column(EncryptedString, nullable=False)
    nik_hash: Mapped[str] = mapped_column(CHAR(64), nullable=False)
    no_bpjs_encrypted: Mapped[Optional[str]] = mapped_column(EncryptedString, nullable=True)
    no_bpjs_hash: Mapped[Optional[str]] = mapped_column(CHAR(64), nullable=True)
    nama_pasien: Mapped[str] = mapped_column(String(150), nullable=False)
    jenis_kelamin: Mapped[JenisKelaminEnum] = mapped_column(
        Enum(JenisKelaminEnum, values_callable=lambda obj: [e.value for e in obj], name="jenis_kelamin_enum"),
        nullable=False,
    )
    tanggal_lahir: Mapped[date] = mapped_column(Date, nullable=False)
    golongan_darah: Mapped[GolonganDarahEnum] = mapped_column(
        Enum(GolonganDarahEnum, values_callable=lambda obj: [e.value for e in obj], name="golongan_darah_enum"),
        default=GolonganDarahEnum.TIDAK_TAHU,
        nullable=False,
    )
    no_telepon: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    alamat_domisili: Mapped[str] = mapped_column(Text, nullable=False)
    ihs_number: Mapped[Optional[str]] = mapped_column(
        String(50), nullable=True, comment="Identitas Pasien SATUSEHAT"
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.now(), onupdate=func.now(), nullable=False
    )

    # Relationships
    kunjungans: Mapped[List["Kunjungan"]] = relationship(
        "Kunjungan", back_populates="pasien", cascade="all, delete-orphan"
    )

    @property
    def nik(self) -> str:
        """Returns decrypted NIK plain text."""
        return self.nik_encrypted

    @property
    def no_bpjs(self) -> Optional[str]:
        """Returns decrypted BPJS number plain text."""
        return self.no_bpjs_encrypted

    __table_args__ = (
        Index("idx_nik_hash", "nik_hash"),
        Index("idx_bpjs_hash", "no_bpjs_hash"),
        Index("idx_nama_tgllahir", "nama_pasien", "tanggal_lahir"),
        {
            "mysql_engine": "InnoDB",
            "mysql_charset": "utf8mb4",
            "mysql_collate": "utf8mb4_unicode_ci",
        },
    )
