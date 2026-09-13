"""Kasir dan Billing Pydantic v2 schemas for SIMRS-IBUNDA."""

from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field
from app.models.kunjungan import PenjaminEnum, StatusKunjunganEnum


class BillingItem(BaseModel):
    kategori: str = Field(..., description="Kategori biaya (ADMINISTRASI, JASA_MEDIS, FARMASI_OBAT)")
    deskripsi: str = Field(..., description="Uraian tindakan / obat / administrasi")
    jumlah: int = Field(default=1, ge=1, description="Volume atau kuantitas")
    tarif_satuan: int = Field(..., ge=0, description="Tarif per unit (Rupiah)")
    total_biaya: int = Field(..., ge=0, description="Subtotal biaya")


class BillingDetailResponse(BaseModel):
    kunjungan_id: int
    nomor_registrasi: str
    pasien_id: int
    nama_pasien: str
    nomor_rm: str
    nama_poli: str
    nama_dokter: str
    penjamin: PenjaminEnum
    nomor_sep: Optional[str] = None
    status_kunjungan: StatusKunjunganEnum
    created_at: datetime
    items: List[BillingItem] = []
    total_tagihan: int = Field(default=0, description="Total keseluruhan tagihan")
    ditanggung_bpjs: int = Field(default=0, description="Nominal klaim yang ditanggung BPJS")
    sisa_harus_dibayar: int = Field(default=0, description="Nominal yang wajib dibayar pasien di kasir")

    model_config = ConfigDict(from_attributes=True)


class PembayaranRequest(BaseModel):
    metode_pembayaran: str = Field(
        ...,
        description="Metode pembayaran (TUNAI, DEBIT, QRIS, KLAIM_BPJS)",
    )
    jumlah_bayar: int = Field(..., ge=0, description="Nominal uang yang diserahkan/dibayar")
    catatan: Optional[str] = Field(None, max_length=255, description="Catatan kasir opsional")


class PembayaranResponse(BaseModel):
    kunjungan_id: int
    nomor_registrasi: str
    status_kunjungan: StatusKunjunganEnum
    nomor_kwitansi: str
    waktu_bayar: datetime
    metode_pembayaran: str
    total_tagihan: int
    total_dibayar: int
    kembalian: int
    kasir_nama: str
    catatan: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)
