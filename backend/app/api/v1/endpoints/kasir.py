"""Kasir dan Billing API Endpoints for SIMRS-IBUNDA."""

from datetime import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import require_roles
from app.core.database import get_db
from app.models.dokter import Dokter
from app.models.kunjungan import Kunjungan, PenjaminEnum, StatusKunjunganEnum
from app.models.pasien import Pasien
from app.models.poli import Poli
from app.models.resep import BentukSediaanEnum, ResepDetail, ResepObat
from app.models.user import User
from app.schemas.kasir import (
    BillingDetailResponse,
    BillingItem,
    PembayaranRequest,
    PembayaranResponse,
)
from app.services.audit_service import record_audit_trail

router = APIRouter(prefix="/kasir", tags=["Kasir & Billing"])

TARIF_SEDIAAN = {
    BentukSediaanEnum.TABLET: 3500,
    BentukSediaanEnum.KAPSUL: 4500,
    BentukSediaanEnum.SIRUP: 28000,
    BentukSediaanEnum.SALEP: 32000,
    BentukSediaanEnum.INJEKSI: 55000,
}


def _calculate_billing_items(kunjungan: Kunjungan) -> List[BillingItem]:
    """Builds itemized billing items for an encounter."""
    items: List[BillingItem] = []

    # 1. Administrasi & Rekam Medis
    items.append(
        BillingItem(
            kategori="ADMINISTRASI",
            deskripsi="Registrasi Admisi & Pengelolaan Berkas Rekam Medis",
            jumlah=1,
            tarif_satuan=25000,
            total_biaya=25000,
        )
    )

    # 2. Jasa Medis Dokter
    dokter_nama = kunjungan.dokter.nama_dokter if kunjungan.dokter else "Dokter Pemeriksa"
    tarif_dokter = 120000 if "Sp." in dokter_nama else 60000
    items.append(
        BillingItem(
            kategori="JASA_MEDIS",
            deskripsi=f"Konsultasi & Pemeriksaan Medis ({dokter_nama})",
            jumlah=1,
            tarif_satuan=tarif_dokter,
            total_biaya=tarif_dokter,
        )
    )

    # 3. Resep Obat Farmasi
    for resep in kunjungan.resep_list:
        for detail in resep.details:
            unit_price = TARIF_SEDIAAN.get(detail.bentuk_sediaan, 5000)
            subtotal = unit_price * detail.jumlah
            items.append(
                BillingItem(
                    kategori="FARMASI_OBAT",
                    deskripsi=f"{detail.nama_obat} ({detail.bentuk_sediaan.value})",
                    jumlah=detail.jumlah,
                    tarif_satuan=unit_price,
                    total_biaya=subtotal,
                )
            )

    return items


@router.get(
    "/antrean",
    response_model=List[BillingDetailResponse],
    summary="Daftar Antrean Pasien di Kasir & Billing",
)
async def get_antrean_kasir(
    status_filter: Optional[StatusKunjunganEnum] = Query(
        None, alias="status", description="Filter status kunjungan (default KASIR)"
    ),
    current_user: User = Depends(require_roles(["CSH", "ADM", "ROOT"])),
    db: AsyncSession = Depends(get_db),
):
    """
    Retrieves queue of patients ready for billing settlement.
    Defaults to status KASIR (pharmacy dispensing completed).
    """
    stmt = (
        select(Kunjungan)
        .options(
            selectinload(Kunjungan.pasien),
            selectinload(Kunjungan.poli),
            selectinload(Kunjungan.dokter),
            selectinload(Kunjungan.resep_list).selectinload(ResepObat.details),
        )
    )

    if status_filter is not None:
        stmt = stmt.where(Kunjungan.status_kunjungan == status_filter)
    else:
        stmt = stmt.where(Kunjungan.status_kunjungan == StatusKunjunganEnum.KASIR)

    stmt = stmt.order_by(Kunjungan.created_at.desc())
    result = await db.execute(stmt)
    kunjungans = result.scalars().all()

    response_list: List[BillingDetailResponse] = []
    for k in kunjungans:
        items = _calculate_billing_items(k)
        total_tagihan = sum(item.total_biaya for item in items)

        if k.penjamin == PenjaminEnum.BPJS:
            ditanggung_bpjs = total_tagihan
            sisa_harus_dibayar = 0
        else:
            ditanggung_bpjs = 0
            sisa_harus_dibayar = total_tagihan

        response_list.append(
            BillingDetailResponse(
                kunjungan_id=k.id,
                nomor_registrasi=k.nomor_registrasi,
                pasien_id=k.pasien_id,
                nama_pasien=k.pasien.nama_pasien if k.pasien else "-",
                nomor_rm=k.pasien.nomor_rm if k.pasien else "-",
                nama_poli=k.poli.nama_poli if k.poli else "-",
                nama_dokter=k.dokter.nama_dokter if k.dokter else "-",
                penjamin=k.penjamin,
                nomor_sep=k.nomor_sep,
                status_kunjungan=k.status_kunjungan,
                created_at=k.created_at,
                items=items,
                total_tagihan=total_tagihan,
                ditanggung_bpjs=ditanggung_bpjs,
                sisa_harus_dibayar=sisa_harus_dibayar,
            )
        )

    return response_list


@router.post(
    "/{kunjungan_id}/bayar",
    response_model=PembayaranResponse,
    summary="Proses Pembayaran Kasir & Penutupan Encounter",
)
async def proses_pembayaran(
    kunjungan_id: int,
    payload: PembayaranRequest,
    request: Request,
    current_user: User = Depends(require_roles(["CSH", "ADM", "ROOT"])),
    db: AsyncSession = Depends(get_db),
):
    """
    Finalizes billing payment for an encounter.
    Transitions kunjungan status to SELESAI.
    Logs cryptographic audit trail and returns cashier digital receipt data.
    """
    stmt = (
        select(Kunjungan)
        .options(
            selectinload(Kunjungan.pasien),
            selectinload(Kunjungan.poli),
            selectinload(Kunjungan.dokter),
            selectinload(Kunjungan.resep_list).selectinload(ResepObat.details),
        )
        .where(Kunjungan.id == kunjungan_id)
    )
    kunjungan = (await db.execute(stmt)).scalar_one_or_none()
    if not kunjungan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Data kunjungan pasien tidak ditemukan",
        )

    if kunjungan.status_kunjungan != StatusKunjunganEnum.KASIR:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Kunjungan tidak berada dalam antrean kasir (status saat ini: {kunjungan.status_kunjungan.value})",
        )

    items = _calculate_billing_items(kunjungan)
    total_tagihan = sum(item.total_biaya for item in items)
    sisa_harus_dibayar = 0 if kunjungan.penjamin == PenjaminEnum.BPJS else total_tagihan

    if kunjungan.penjamin == PenjaminEnum.UMUM and payload.jumlah_bayar < sisa_harus_dibayar:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Nominal pembayaran (Rp {payload.jumlah_bayar:,}) kurang dari total tagihan (Rp {sisa_harus_dibayar:,})",
        )

    kembalian = payload.jumlah_bayar - sisa_harus_dibayar if kunjungan.penjamin == PenjaminEnum.UMUM else 0

    now = datetime.now()
    kwitansi_no = f"KWT-{now.strftime('%Y%m%d')}-{kunjungan.id:04d}"

    old_status = kunjungan.status_kunjungan.value
    kunjungan.status_kunjungan = StatusKunjunganEnum.SELESAI

    ip_addr = request.client.host if request.client else "127.0.0.1"
    await record_audit_trail(
        db=db,
        user_id=current_user.id,
        ip_address=ip_addr,
        aksi="PEMBAYARAN_BILLING_KASIR",
        tabel_terdampak="kunjungan",
        record_id=kunjungan.id,
        payload_before={"status_kunjungan": old_status},
        payload_after={
            "status_kunjungan": StatusKunjunganEnum.SELESAI.value,
            "nomor_kwitansi": kwitansi_no,
            "metode_pembayaran": payload.metode_pembayaran,
            "total_tagihan": total_tagihan,
            "total_dibayar": payload.jumlah_bayar,
            "kembalian": kembalian,
        },
    )

    await db.commit()

    return PembayaranResponse(
        kunjungan_id=kunjungan.id,
        nomor_registrasi=kunjungan.nomor_registrasi,
        status_kunjungan=kunjungan.status_kunjungan,
        nomor_kwitansi=kwitansi_no,
        waktu_bayar=now,
        metode_pembayaran=payload.metode_pembayaran,
        total_tagihan=total_tagihan,
        total_dibayar=payload.jumlah_bayar,
        kembalian=kembalian,
        kasir_nama=current_user.nama_lengkap,
        catatan=payload.catatan,
    )
