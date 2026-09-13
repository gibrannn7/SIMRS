"""Rekam Medis Elektronik (RME) ORM Model for SIMRS-IBUNDA."""

from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING, Any, Dict, List, Optional
from sqlalchemy import (
    JSON,
    BigInteger,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    SmallInteger,
    String,
    Text,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base

if TYPE_CHECKING:
    from app.models.dokter import Dokter
    from app.models.kunjungan import Kunjungan


class RekamMedis(Base):
    """
    Rekam Medis Elektronik (RME).
    Stores nurse triage vital signs, doctor SOAP assessments,
    ICD-10 primary/secondary diagnoses, ICD-9 procedures, and obgyn partographs.
    """

    __tablename__ = "rekam_medis"

    id: Mapped[int] = mapped_column(
        BigInteger().with_variant(Integer, "sqlite"),
        primary_key=True,
        autoincrement=True,
    )
    kunjungan_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("kunjungan.id"), unique=True, nullable=False
    )
    dokter_id: Mapped[int] = mapped_column(Integer, ForeignKey("dokter.id"), nullable=False)

    # Tanda-Tanda Vital (Triage Perawat / Bidan)
    sistole: Mapped[Optional[int]] = mapped_column(SmallInteger, nullable=True)
    diastole: Mapped[Optional[int]] = mapped_column(SmallInteger, nullable=True)
    suhu_tubuh: Mapped[Optional[Decimal]] = mapped_column(Numeric(4, 1), nullable=True)
    nadi: Mapped[Optional[int]] = mapped_column(SmallInteger, nullable=True)
    pernapasan: Mapped[Optional[int]] = mapped_column(SmallInteger, nullable=True)
    berat_badan: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 2), nullable=True)
    tinggi_badan: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 2), nullable=True)

    # Asesmen Medis & Diagnosis (Dokter)
    keluhan_utama: Mapped[str] = mapped_column(Text, nullable=False)
    riwayat_penyakit: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    diagnosis_icd10_primer: Mapped[str] = mapped_column(String(10), nullable=False)
    diagnosis_icd10_sekunder: Mapped[Optional[List[str]]] = mapped_column(
        JSON, nullable=True, comment="Array ICD-10 tambahan"
    )
    tindakan_icd9: Mapped[Optional[List[str]]] = mapped_column(
        JSON, nullable=True, comment="Array ICD-9 CM"
    )
    catatan_klinis: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    partograf_data: Mapped[Optional[Dict[str, Any]]] = mapped_column(
        JSON, nullable=True, comment="Khusus persalinan/obgyn: bukaan, djj, his"
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.now(), nullable=False
    )

    # Relationships
    kunjungan: Mapped["Kunjungan"] = relationship("Kunjungan", back_populates="rekam_medis")
    dokter: Mapped["Dokter"] = relationship("Dokter", back_populates="rekam_medis_list")

    __table_args__ = (
        {
            "mysql_engine": "InnoDB",
            "mysql_charset": "utf8mb4",
        },
    )
