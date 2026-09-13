"""Antrean Pydantic v2 validation and serialization schemas."""

from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict
from app.models.antrean import StatusPanggilanEnum


class AntreanBase(BaseModel):
    kode_awalan: str
    nomor_urut: int
    nomor_lengkap: str
    status_panggilan: StatusPanggilanEnum = StatusPanggilanEnum.BELUM
    counter_panggilan: int = 0


class AntreanResponse(AntreanBase):
    id: int
    kunjungan_id: int
    waktu_panggil: Optional[datetime] = None
    created_at: datetime
    nama_pasien: Optional[str] = None
    nomor_rm: Optional[str] = None
    nama_poli: Optional[str] = None
    nama_dokter: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)
