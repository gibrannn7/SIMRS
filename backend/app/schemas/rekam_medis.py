"""Rekam Medis Elektronik (RME) Pydantic v2 schemas."""

from datetime import datetime
from decimal import Decimal
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field


class TriageVitalCreate(BaseModel):
    keluhan_utama: Optional[str] = Field(None, description="Keluhan awal yang disampaikan pasien saat triage")
    sistole: Optional[int] = Field(None, ge=40, le=300, description="Tekanan darah sistolik (mmHg)")
    diastole: Optional[int] = Field(None, ge=20, le=200, description="Tekanan darah diastolik (mmHg)")
    suhu_tubuh: Optional[Decimal] = Field(None, ge=30.0, le=45.0, description="Suhu tubuh pasien (Celsius)")
    nadi: Optional[int] = Field(None, ge=30, le=250, description="Frekuensi denyut nadi per menit")
    pernapasan: Optional[int] = Field(None, ge=8, le=80, description="Frekuensi pernapasan per menit")
    berat_badan: Optional[Decimal] = Field(None, ge=0.5, le=500.0, description="Berat badan (kg)")
    tinggi_badan: Optional[Decimal] = Field(None, ge=20.0, le=250.0, description="Tinggi badan (cm)")


class RekamMedisCreate(BaseModel):
    keluhan_utama: str = Field(..., min_length=3, description="Keluhan utama pasien (Subjektif)")
    riwayat_penyakit: Optional[str] = Field(None, description="Riwayat penyakit sekarang & terdahulu")
    diagnosis_icd10_primer: str = Field(..., description="Kode ICD-10 diagnosis primer (misal: O26.9)")
    diagnosis_icd10_sekunder: Optional[List[str]] = Field(
        None, description="Daftar kode ICD-10 diagnosis sekunder"
    )
    tindakan_icd9: Optional[List[str]] = Field(None, description="Daftar kode prosedur medis ICD-9 CM")
    catatan_klinis: Optional[str] = Field(None, description="Catatan klinis / Plan penatalaksanaan")
    partograf_data: Optional[Dict[str, Any]] = Field(
        None, description="Data partograf obgyn: pembukaan serviks, DJJ, kontraksi his"
    )


class RekamMedisResponse(BaseModel):
    id: int
    kunjungan_id: int
    dokter_id: int
    sistole: Optional[int] = None
    diastole: Optional[int] = None
    suhu_tubuh: Optional[Decimal] = None
    nadi: Optional[int] = None
    pernapasan: Optional[int] = None
    berat_badan: Optional[Decimal] = None
    tinggi_badan: Optional[Decimal] = None
    keluhan_utama: str
    riwayat_penyakit: Optional[str] = None
    diagnosis_icd10_primer: str
    diagnosis_icd10_sekunder: Optional[List[str]] = None
    tindakan_icd9: Optional[List[str]] = None
    catatan_klinis: Optional[str] = None
    partograf_data: Optional[Dict[str, Any]] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class RekamMedisTimelineItem(BaseModel):
    kunjungan_id: int
    nomor_registrasi: str
    waktu_kunjungan: datetime
    nama_poli: str
    nama_dokter: str
    diagnosis_icd10_primer: Optional[str] = None
    keluhan_utama: Optional[str] = None
    catatan_klinis: Optional[str] = None
    partograf_data: Optional[Dict[str, Any]] = None
