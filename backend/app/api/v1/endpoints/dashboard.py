"""Dashboard Analytics & Real Operational Summaries Endpoints."""

import logging
from datetime import datetime
from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.antrean import Antrean, StatusPanggilanEnum
from app.models.kunjungan import Kunjungan, PenjaminEnum, StatusKunjunganEnum
from app.models.poli import Poli
from app.models.rekam_medis import RekamMedis
from app.models.resep import ResepObat, StatusResepEnum
from app.models.user import User
from app.schemas.dashboard import (
    AntreanTerkiniItem,
    DashboardRekapResponse,
    DistribusiPoliItem,
    RasioPenjaminItem,
    RingkasanOperasional,
    TopDiagnosisItem,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/dashboard", tags=["Dashboard & Analitik"])


@router.get(
    "/rekap",
    response_model=DashboardRekapResponse,
    summary="Rekap Operasional Dashboard Realtime",
)
async def get_dashboard_rekap(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Returns real operational aggregates for today:
    - Operational summary counts (visits, active queues, completed, pharmacy).
    - 5 latest active queue tickets.
    - Patient distribution across polyclinics.
    - Guarantor ratio (BPJS vs Umum).
    - Top 5 ICD-10 diagnoses.
    """
    now = datetime.now()
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)

    # 1. Total Kunjungan Hari Ini
    stmt_total_kunjungan = select(func.count(Kunjungan.id)).where(
        Kunjungan.created_at >= today_start
    )
    total_kunjungan_res = await db.execute(stmt_total_kunjungan)
    total_kunjungan = total_kunjungan_res.scalar() or 0

    # 2. Antrean Aktif Hari Ini (BELUM, PANGGIL_LOKET, PANGGIL_POLI, SEDANG_DILAYANI)
    active_statuses = [
        StatusPanggilanEnum.BELUM,
        StatusPanggilanEnum.PANGGIL_LOKET,
        StatusPanggilanEnum.PANGGIL_POLI,
        StatusPanggilanEnum.SEDANG_DILAYANI,
    ]
    stmt_antrean_aktif = select(func.count(Antrean.id)).where(
        Antrean.created_at >= today_start,
        Antrean.status_panggilan.in_(active_statuses),
    )
    antrean_aktif_res = await db.execute(stmt_antrean_aktif)
    antrean_aktif = antrean_aktif_res.scalar() or 0

    # 3. Pasien Selesai Hari Ini
    stmt_selesai = select(func.count(Kunjungan.id)).where(
        Kunjungan.created_at >= today_start,
        Kunjungan.status_kunjungan == StatusKunjunganEnum.SELESAI,
    )
    selesai_res = await db.execute(stmt_selesai)
    pasien_selesai = selesai_res.scalar() or 0

    # 4. Antrean Farmasi (Resep MENUNGGU_VERIFIKASI atau DIRACIK)
    pharmacy_active_statuses = [
        StatusResepEnum.MENUNGGU_VERIFIKASI,
        StatusResepEnum.DIRACIK,
    ]
    stmt_farmasi = select(func.count(ResepObat.id)).where(
        ResepObat.created_at >= today_start,
        ResepObat.status_resep.in_(pharmacy_active_statuses),
    )
    farmasi_res = await db.execute(stmt_farmasi)
    antrean_farmasi = farmasi_res.scalar() or 0

    ringkasan = RingkasanOperasional(
        total_kunjungan=total_kunjungan,
        antrean_aktif=antrean_aktif,
        pasien_selesai=pasien_selesai,
        antrean_farmasi=antrean_farmasi,
    )

    # 5. Antrean Terkini (5 tiket antrean hari ini terbaru)
    stmt_antrean_terkini = (
        select(Antrean)
        .join(Kunjungan, Antrean.kunjungan_id == Kunjungan.id)
        .options(
            selectinload(Antrean.kunjungan).selectinload(Kunjungan.poli),
            selectinload(Antrean.kunjungan).selectinload(Kunjungan.pasien),
        )
        .where(Antrean.created_at >= today_start)
        .order_by(Antrean.id.desc())
        .limit(5)
    )
    antrean_terkini_res = await db.execute(stmt_antrean_terkini)
    antrean_rows = antrean_terkini_res.scalars().all()

    antrean_terkini = []
    for item in antrean_rows:
        nama_poli = (
            item.kunjungan.poli.nama_poli
            if item.kunjungan and item.kunjungan.poli
            else "-"
        )
        nama_pasien = (
            item.kunjungan.pasien.nama_pasien
            if item.kunjungan and item.kunjungan.pasien
            else "-"
        )
        nomor_rm = (
            item.kunjungan.pasien.nomor_rm
            if item.kunjungan and item.kunjungan.pasien
            else "-"
        )
        antrean_terkini.append(
            AntreanTerkiniItem(
                id=item.id,
                nomor_lengkap=item.nomor_lengkap,
                nama_poli=nama_poli,
                nama_pasien=nama_pasien,
                nomor_rm=nomor_rm,
                waktu_panggil=item.waktu_panggil,
                status_panggilan=item.status_panggilan.value,
            )
        )

    # 6. Distribusi Pasien per Poliklinik
    stmt_poli = (
        select(Poli.nama_poli, func.count(Kunjungan.id))
        .outerjoin(
            Kunjungan,
            (Kunjungan.poli_id == Poli.id) & (Kunjungan.created_at >= today_start),
        )
        .group_by(Poli.id, Poli.nama_poli)
        .order_by(func.count(Kunjungan.id).desc())
    )
    poli_res = await db.execute(stmt_poli)
    distribusi_poli = []
    for nama_poli, count in poli_res.all():
        pct = (
            round((count / total_kunjungan) * 100.0, 1) if total_kunjungan > 0 else 0.0
        )
        distribusi_poli.append(
            DistribusiPoliItem(
                nama_poli=nama_poli,
                jumlah=count,
                persentase=pct,
            )
        )

    # 7. Rasio Penjamin Pasien (Umum vs BPJS)
    stmt_penjamin = (
        select(Kunjungan.penjamin, func.count(Kunjungan.id))
        .where(Kunjungan.created_at >= today_start)
        .group_by(Kunjungan.penjamin)
    )
    penjamin_res = await db.execute(stmt_penjamin)
    penjamin_map = {row[0]: row[1] for row in penjamin_res.all()}

    umum_count = penjamin_map.get(PenjaminEnum.UMUM, 0)
    bpjs_count = penjamin_map.get(PenjaminEnum.BPJS, 0) + penjamin_map.get(
        PenjaminEnum.ASURANSI_SWASTA, 0
    )

    total_penjamin = umum_count + bpjs_count
    umum_persen = (
        round((umum_count / total_penjamin) * 100.0, 1) if total_penjamin > 0 else 0.0
    )
    bpjs_persen = (
        round((bpjs_count / total_penjamin) * 100.0, 1) if total_penjamin > 0 else 0.0
    )

    rasio_penjamin = RasioPenjaminItem(
        umum_count=umum_count,
        umum_persen=umum_persen,
        bpjs_count=bpjs_count,
        bpjs_persen=bpjs_persen,
    )

    # 8. Top 5 Diagnosis ICD-10 Hari Ini
    stmt_diagnosis = (
        select(RekamMedis.diagnosis_icd10_primer, func.count(RekamMedis.id))
        .where(
            RekamMedis.created_at >= today_start,
            RekamMedis.diagnosis_icd10_primer.is_not(None),
            RekamMedis.diagnosis_icd10_primer != "",
        )
        .group_by(RekamMedis.diagnosis_icd10_primer)
        .order_by(func.count(RekamMedis.id).desc())
        .limit(5)
    )
    diagnosis_res = await db.execute(stmt_diagnosis)
    top_diagnosis = [
        TopDiagnosisItem(kode_icd=row[0], jumlah=row[1]) for row in diagnosis_res.all()
    ]

    return DashboardRekapResponse(
        ringkasan=ringkasan,
        antrean_terkini=antrean_terkini,
        distribusi_poli=distribusi_poli,
        rasio_penjamin=rasio_penjamin,
        top_diagnosis=top_diagnosis,
    )
