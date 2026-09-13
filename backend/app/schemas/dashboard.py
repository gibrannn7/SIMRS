"""Pydantic v2 schemas for Dashboard Analytics & Summaries."""

from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, ConfigDict


class RingkasanOperasional(BaseModel):
    total_kunjungan: int
    antrean_aktif: int
    pasien_selesai: int
    antrean_farmasi: int


class AntreanTerkiniItem(BaseModel):
    id: int
    nomor_lengkap: str
    nama_poli: str
    nama_pasien: str
    nomor_rm: str
    waktu_panggil: Optional[datetime] = None
    status_panggilan: str

    model_config = ConfigDict(from_attributes=True)


class DistribusiPoliItem(BaseModel):
    nama_poli: str
    jumlah: int
    persentase: float


class RasioPenjaminItem(BaseModel):
    umum_count: int
    umum_persen: float
    bpjs_count: int
    bpjs_persen: float


class TopDiagnosisItem(BaseModel):
    kode_icd: str
    jumlah: int


class DashboardRekapResponse(BaseModel):
    ringkasan: RingkasanOperasional
    antrean_terkini: List[AntreanTerkiniItem]
    distribusi_poli: List[DistribusiPoliItem]
    rasio_penjamin: RasioPenjaminItem
    top_diagnosis: List[TopDiagnosisItem]
