"""E-Resep and Pharmacy Pydantic v2 schemas."""

from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field
from app.models.resep import BentukSediaanEnum, StatusResepEnum


class ResepItemCreate(BaseModel):
    nama_obat: str = Field(..., min_length=2, max_length=150, description="Nama sediaan obat")
    bentuk_sediaan: BentukSediaanEnum = Field(..., description="Bentuk sediaan obat")
    jumlah: int = Field(..., ge=1, description="Jumlah unit obat yang diberikan")
    aturan_pakai: str = Field(..., min_length=2, max_length=100, description="Petunjuk pemakaian (misal: 3x1 setelah makan)")
    iterasi: int = Field(default=0, ge=0, description="Jumlah iterasi resep (0 jika tidak ada)")


class ResepCreate(BaseModel):
    items: List[ResepItemCreate] = Field(..., min_length=1, description="Daftar item obat dalam resep")


class ResepItemResponse(BaseModel):
    id: int
    resep_id: int
    nama_obat: str
    bentuk_sediaan: BentukSediaanEnum
    jumlah: int
    aturan_pakai: str
    iterasi: int

    model_config = ConfigDict(from_attributes=True)


class ResepResponse(BaseModel):
    id: int
    kunjungan_id: int
    dokter_id: int
    nomor_resep: str
    status_resep: StatusResepEnum
    created_at: datetime
    details: List[ResepItemResponse] = []
    nama_pasien: Optional[str] = None
    nomor_rm: Optional[str] = None
    nama_poli: Optional[str] = None
    nama_dokter: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class ResepStatusUpdate(BaseModel):
    status_resep: StatusResepEnum = Field(..., description="Status baru proses resep di farmasi")
