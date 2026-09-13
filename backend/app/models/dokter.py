"""Dokter ORM Model for SIMRS-IBUNDA."""

from datetime import datetime
from typing import TYPE_CHECKING, List, Optional
from sqlalchemy import DateTime, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base

if TYPE_CHECKING:
    from app.models.kunjungan import Kunjungan
    from app.models.poli import Poli
    from app.models.rekam_medis import RekamMedis
    from app.models.resep import ResepObat


class Dokter(Base):
    """
    Master Dokter & Tenaga Medis.
    Maps internal hospital doctor codes to SATUSEHAT Practitioner resources.
    """

    __tablename__ = "dokter"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    kode_dokter: Mapped[str] = mapped_column(
        String(20),
        unique=True,
        nullable=False,
        comment="Kode identitas internal dokter (misal: DOC-001)",
    )
    sip_number: Mapped[str] = mapped_column(String(50), nullable=False)
    nama_dokter: Mapped[str] = mapped_column(String(150), nullable=False)
    spesialisasi: Mapped[str] = mapped_column(String(100), nullable=False)
    poli_id: Mapped[int] = mapped_column(
        ForeignKey("poli.id", ondelete="RESTRICT"), nullable=False
    )
    ihs_practitioner: Mapped[Optional[str]] = mapped_column(
        String(50), nullable=True, comment="Practitioner ID resmi SATUSEHAT"
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.now(), nullable=False
    )

    # Relationships
    poli: Mapped["Poli"] = relationship("Poli", back_populates="dokters")
    kunjungans: Mapped[List["Kunjungan"]] = relationship("Kunjungan", back_populates="dokter")
    rekam_medis_list: Mapped[List["RekamMedis"]] = relationship(
        "RekamMedis", back_populates="dokter"
    )
    resep_list: Mapped[List["ResepObat"]] = relationship("ResepObat", back_populates="dokter")

    __table_args__ = (
        {
            "mysql_engine": "InnoDB",
            "mysql_charset": "utf8mb4",
        },
    )
