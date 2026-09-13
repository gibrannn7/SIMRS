"""Poli ORM Model for SIMRS-IBUNDA."""

from typing import TYPE_CHECKING, List, Optional
from sqlalchemy import Boolean, Integer, SmallInteger, String
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base

if TYPE_CHECKING:
    from app.models.dokter import Dokter
    from app.models.kunjungan import Kunjungan


class Poli(Base):
    """
    Master Poliklinik & Unit Layanan.
    Maps internal hospital clinic codes to SATUSEHAT Location resources.
    """

    __tablename__ = "poli"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    kode_poli: Mapped[str] = mapped_column(
        String(10),
        unique=True,
        nullable=False,
        comment="Kode poli internal (misal: POL-OBG, POL-ANA)",
    )
    ihs_location_id: Mapped[Optional[str]] = mapped_column(
        String(50), nullable=True, comment="Location ID resmi SATUSEHAT FHIR"
    )
    nama_poli: Mapped[str] = mapped_column(String(100), nullable=False)
    lokasi_lantai: Mapped[int] = mapped_column(SmallInteger, default=1, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    # Relationships
    dokters: Mapped[List["Dokter"]] = relationship("Dokter", back_populates="poli")
    kunjungans: Mapped[List["Kunjungan"]] = relationship("Kunjungan", back_populates="poli")

    __table_args__ = (
        {
            "mysql_engine": "InnoDB",
            "mysql_charset": "utf8mb4",
        },
    )
