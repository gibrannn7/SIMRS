"""Pasien Pydantic v2 validation and serialization schemas."""

from datetime import date, datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator
from app.models.pasien import GolonganDarahEnum, JenisKelaminEnum


class PasienBase(BaseModel):
    nama_pasien: str = Field(..., min_length=2, max_length=150, description="Nama lengkap pasien sesuai KTP")
    jenis_kelamin: JenisKelaminEnum = Field(..., description="Jenis kelamin (L: Laki-laki, P: Perempuan)")
    tanggal_lahir: date = Field(..., description="Tanggal lahir pasien (YYYY-MM-DD)")
    golongan_darah: Optional[GolonganDarahEnum] = Field(
        default=GolonganDarahEnum.TIDAK_TAHU, description="Golongan darah pasien"
    )
    no_telepon: Optional[str] = Field(None, max_length=20, description="Nomor telepon/WhatsApp aktif")
    alamat_domisili: str = Field(..., min_length=5, description="Alamat domisili lengkap pasien")

    @field_validator("golongan_darah", mode="before")
    @classmethod
    def normalize_golongan_darah(cls, v):
        if not v or v == "null":
            return GolonganDarahEnum.TIDAK_TAHU
        return v

    @field_validator("no_telepon", mode="before")
    @classmethod
    def normalize_no_telepon(cls, v):
        if not v or v == "null":
            return None
        return str(v).strip()


class PasienCreate(PasienBase):
    nik: str = Field(
        ...,
        pattern=r"^\d{16}$",
        description="Nomor Induk Kependudukan (tepat 16 digit)",
    )
    no_bpjs: Optional[str] = Field(
        None,
        pattern=r"^\d{13}$",
        description="Nomor Kartu BPJS Kesehatan (13 digit)",
    )

    @field_validator("no_bpjs", mode="before")
    @classmethod
    def normalize_no_bpjs(cls, v):
        if not v or v == "null":
            return None
        return str(v).strip()


class PasienResponse(PasienBase):
    id: int
    nomor_rm: str
    nik: str
    no_bpjs: Optional[str] = None
    ihs_number: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class PasienSearchResult(BaseModel):
    total: int
    data: list[PasienResponse]
