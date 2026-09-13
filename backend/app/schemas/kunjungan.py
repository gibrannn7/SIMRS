"""Kunjungan Pydantic v2 validation and serialization schemas."""

from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator
from app.models.kunjungan import PenjaminEnum, StatusKunjunganEnum
from app.schemas.antrean import AntreanResponse


class KunjunganBase(BaseModel):
    poli_id: int = Field(..., description="ID Poliklinik tujuan")
    dokter_id: int = Field(..., description="ID Dokter pemeriksa")
    penjamin: PenjaminEnum = Field(
        default=PenjaminEnum.UMUM, description="Penjamin (UMUM, BPJS, ASURANSI_SWASTA)"
    )
    nomor_sep: Optional[str] = Field(
        None, description="Nomor SEP kartu rujukan jika penjamin BPJS Kesehatan"
    )

    @field_validator("nomor_sep", mode="before")
    @classmethod
    def normalize_nomor_sep(cls, v):
        if not v or v == "null":
            return None
        return str(v).strip()


class KunjunganCreate(KunjunganBase):
    pass


class KunjunganResponse(KunjunganBase):
    id: int
    nomor_registrasi: str
    pasien_id: int
    status_kunjungan: StatusKunjunganEnum
    created_at: datetime
    antrean: Optional[AntreanResponse] = None

    model_config = ConfigDict(from_attributes=True)
