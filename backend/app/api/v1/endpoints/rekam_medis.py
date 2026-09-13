"""Rekam Medis Elektronik (RME) and E-Prescription API Endpoints."""

from datetime import datetime, timezone
from typing import List
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user, require_roles
from app.core.database import get_db
from app.models.kunjungan import Kunjungan, StatusKunjunganEnum
from app.models.pasien import Pasien
from app.models.rekam_medis import RekamMedis
from app.models.resep import ResepDetail, ResepObat, StatusResepEnum
from app.models.user import User
from app.schemas.rekam_medis import (
    RekamMedisCreate,
    RekamMedisResponse,
    RekamMedisTimelineItem,
    TriageVitalCreate,
)
from app.schemas.resep import ResepCreate, ResepResponse
from app.services.audit_service import record_audit_trail

router = APIRouter(prefix="/rekam-medis", tags=["Rekam Medis Elektronik"])


@router.get("/status")
async def rme_status():
    """Returns RME service status."""
    return {"message": "Modul RME SIMRS-IBUNDA aktif"}


@router.post(
    "/{kunjungan_id}/triage",
    response_model=RekamMedisResponse,
    status_code=status.HTTP_200_OK,
    summary="Pencatatan Tanda Vital & Triase Perawat",
)
async def input_triage(
    kunjungan_id: int,
    payload: TriageVitalCreate,
    request: Request,
    current_user: User = Depends(require_roles(["NRS", "DOC"])),
    db: AsyncSession = Depends(get_db),
):
    """
    Records nurse triage vital signs (blood pressure, temperature, pulse, respiration, weight, height).
    Advances visit status to MENUNGGU_DOKTER and creates an immutable audit trail.
    """
    kunjungan = await db.get(Kunjungan, kunjungan_id)
    if not kunjungan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Kunjungan tidak ditemukan",
        )

    stmt = select(RekamMedis).where(RekamMedis.kunjungan_id == kunjungan_id)
    rme = (await db.execute(stmt)).scalar_one_or_none()

    payload_before = None
    if rme:
        payload_before = {
            "sistole": rme.sistole,
            "diastole": rme.diastole,
            "suhu_tubuh": float(rme.suhu_tubuh) if rme.suhu_tubuh else None,
            "nadi": rme.nadi,
            "pernapasan": rme.pernapasan,
            "berat_badan": float(rme.berat_badan) if rme.berat_badan else None,
            "tinggi_badan": float(rme.tinggi_badan) if rme.tinggi_badan else None,
            "keluhan_utama": rme.keluhan_utama,
        }
        if payload.sistole is not None:
            rme.sistole = payload.sistole
        if payload.diastole is not None:
            rme.diastole = payload.diastole
        if payload.suhu_tubuh is not None:
            rme.suhu_tubuh = payload.suhu_tubuh
        if payload.nadi is not None:
            rme.nadi = payload.nadi
        if payload.pernapasan is not None:
            rme.pernapasan = payload.pernapasan
        if payload.berat_badan is not None:
            rme.berat_badan = payload.berat_badan
        if payload.tinggi_badan is not None:
            rme.tinggi_badan = payload.tinggi_badan
        if payload.keluhan_utama:
            rme.keluhan_utama = payload.keluhan_utama
    else:
        rme = RekamMedis(
            kunjungan_id=kunjungan.id,
            dokter_id=kunjungan.dokter_id,
            sistole=payload.sistole,
            diastole=payload.diastole,
            suhu_tubuh=payload.suhu_tubuh,
            nadi=payload.nadi,
            pernapasan=payload.pernapasan,
            berat_badan=payload.berat_badan,
            tinggi_badan=payload.tinggi_badan,
            keluhan_utama=payload.keluhan_utama or "Pemeriksaan Triage Awal",
            diagnosis_icd10_primer="-",
        )
        db.add(rme)
        await db.flush()

    if kunjungan.status_kunjungan == StatusKunjunganEnum.MENUNGGU_TRIAGE:
        kunjungan.status_kunjungan = StatusKunjunganEnum.MENUNGGU_DOKTER

    ip_addr = request.client.host if request.client else "127.0.0.1"
    await record_audit_trail(
        db=db,
        user_id=current_user.id,
        ip_address=ip_addr,
        aksi="INPUT_TRIAGE",
        tabel_terdampak="rekam_medis",
        record_id=rme.id,
        payload_before=payload_before,
        payload_after={
            "sistole": rme.sistole,
            "diastole": rme.diastole,
            "suhu_tubuh": float(rme.suhu_tubuh) if rme.suhu_tubuh else None,
            "nadi": rme.nadi,
            "pernapasan": rme.pernapasan,
            "berat_badan": float(rme.berat_badan) if rme.berat_badan else None,
            "tinggi_badan": float(rme.tinggi_badan) if rme.tinggi_badan else None,
            "status_kunjungan": kunjungan.status_kunjungan.value,
        },
    )

    await db.commit()
    await db.refresh(rme)
    return RekamMedisResponse.model_validate(rme)


@router.post(
    "/{kunjungan_id}/asesmen",
    response_model=RekamMedisResponse,
    status_code=status.HTTP_200_OK,
    summary="Asesmen Medis SOAP, ICD-10 & Partograf",
)
async def input_asesmen(
    kunjungan_id: int,
    payload: RekamMedisCreate,
    request: Request,
    current_user: User = Depends(require_roles(["DOC"])),
    db: AsyncSession = Depends(get_db),
):
    """
    Submits doctor SOAP assessment, ICD-10 primary/secondary diagnoses, ICD-9 procedures,
    and optional obgyn partograph tracking data. Advances visit status to DIPERIKSA.
    """
    kunjungan = await db.get(Kunjungan, kunjungan_id)
    if not kunjungan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Kunjungan tidak ditemukan",
        )

    stmt = select(RekamMedis).where(RekamMedis.kunjungan_id == kunjungan_id)
    rme = (await db.execute(stmt)).scalar_one_or_none()

    payload_before = None
    if rme:
        payload_before = {
            "keluhan_utama": rme.keluhan_utama,
            "diagnosis_icd10_primer": rme.diagnosis_icd10_primer,
            "diagnosis_icd10_sekunder": rme.diagnosis_icd10_sekunder,
            "tindakan_icd9": rme.tindakan_icd9,
            "catatan_klinis": rme.catatan_klinis,
            "has_partograf": bool(rme.partograf_data),
        }
        rme.keluhan_utama = payload.keluhan_utama
        rme.riwayat_penyakit = payload.riwayat_penyakit
        rme.diagnosis_icd10_primer = payload.diagnosis_icd10_primer
        rme.diagnosis_icd10_sekunder = payload.diagnosis_icd10_sekunder
        rme.tindakan_icd9 = payload.tindakan_icd9
        rme.catatan_klinis = payload.catatan_klinis
        rme.partograf_data = payload.partograf_data
    else:
        rme = RekamMedis(
            kunjungan_id=kunjungan.id,
            dokter_id=kunjungan.dokter_id,
            keluhan_utama=payload.keluhan_utama,
            riwayat_penyakit=payload.riwayat_penyakit,
            diagnosis_icd10_primer=payload.diagnosis_icd10_primer,
            diagnosis_icd10_sekunder=payload.diagnosis_icd10_sekunder,
            tindakan_icd9=payload.tindakan_icd9,
            catatan_klinis=payload.catatan_klinis,
            partograf_data=payload.partograf_data,
        )
        db.add(rme)
        await db.flush()

    kunjungan.status_kunjungan = StatusKunjunganEnum.DIPERIKSA

    ip_addr = request.client.host if request.client else "127.0.0.1"
    await record_audit_trail(
        db=db,
        user_id=current_user.id,
        ip_address=ip_addr,
        aksi="INPUT_ASESMEN_DOKTER",
        tabel_terdampak="rekam_medis",
        record_id=rme.id,
        payload_before=payload_before,
        payload_after={
            "diagnosis_icd10_primer": rme.diagnosis_icd10_primer,
            "has_partograf": bool(rme.partograf_data),
            "status_kunjungan": kunjungan.status_kunjungan.value,
        },
    )

    await db.commit()
    await db.refresh(rme)
    return RekamMedisResponse.model_validate(rme)


@router.get(
    "/riwayat/{pasien_id}",
    response_model=List[RekamMedisTimelineItem],
    summary="Timeline Riwayat Rekam Medis Pasien",
)
async def get_riwayat_pasien(
    pasien_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Retrieves chronological medical records and encounter timeline for a patient.
    """
    pasien = await db.get(Pasien, pasien_id)
    if not pasien:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pasien tidak ditemukan",
        )

    stmt = (
        select(Kunjungan)
        .options(
            selectinload(Kunjungan.poli),
            selectinload(Kunjungan.dokter),
            selectinload(Kunjungan.rekam_medis),
        )
        .where(Kunjungan.pasien_id == pasien_id)
        .order_by(Kunjungan.created_at.desc())
    )
    result = await db.execute(stmt)
    kunjungans = result.scalars().all()

    timeline: List[RekamMedisTimelineItem] = []
    for k in kunjungans:
        rme = k.rekam_medis
        timeline.append(
            RekamMedisTimelineItem(
                kunjungan_id=k.id,
                nomor_registrasi=k.nomor_registrasi,
                waktu_kunjungan=k.created_at,
                nama_poli=k.poli.nama_poli if k.poli else "-",
                nama_dokter=k.dokter.nama_dokter if k.dokter else "-",
                diagnosis_icd10_primer=rme.diagnosis_icd10_primer if rme else None,
                keluhan_utama=rme.keluhan_utama if rme else None,
                catatan_klinis=rme.catatan_klinis if rme else None,
                partograf_data=rme.partograf_data if rme else None,
            )
        )

    return timeline


@router.post(
    "/{kunjungan_id}/resep",
    response_model=ResepResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Pembuatan E-Resep Obat",
)
async def create_resep(
    kunjungan_id: int,
    payload: ResepCreate,
    request: Request,
    current_user: User = Depends(require_roles(["DOC"])),
    db: AsyncSession = Depends(get_db),
):
    """
    Issues an electronic prescription with format RSP-YYYYMMDD-XXXX and detailed medication items.
    Transitions encounter status to FARMASI and logs cryptographic audit trail.
    """
    kunjungan = await db.get(Kunjungan, kunjungan_id)
    if not kunjungan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Kunjungan tidak ditemukan",
        )

    today_str = datetime.now(timezone.utc).strftime("%Y%m%d")
    prefix = f"RSP-{today_str}-"
    stmt_count = select(func.count(ResepObat.id)).where(
        ResepObat.nomor_resep.like(f"{prefix}%")
    )
    count = (await db.execute(stmt_count)).scalar() or 0
    nomor_resep = f"{prefix}{count + 1:04d}"

    resep = ResepObat(
        kunjungan_id=kunjungan.id,
        dokter_id=kunjungan.dokter_id,
        nomor_resep=nomor_resep,
        status_resep=StatusResepEnum.MENUNGGU_VERIFIKASI,
    )
    db.add(resep)
    await db.flush()

    for item in payload.items:
        detail = ResepDetail(
            resep_id=resep.id,
            nama_obat=item.nama_obat,
            bentuk_sediaan=item.bentuk_sediaan,
            jumlah=item.jumlah,
            aturan_pakai=item.aturan_pakai,
            iterasi=item.iterasi,
        )
        db.add(detail)

    await db.flush()

    kunjungan.status_kunjungan = StatusKunjunganEnum.FARMASI

    ip_addr = request.client.host if request.client else "127.0.0.1"
    await record_audit_trail(
        db=db,
        user_id=current_user.id,
        ip_address=ip_addr,
        aksi="BUAT_E_RESEP",
        tabel_terdampak="resep_obat",
        record_id=resep.id,
        payload_before=None,
        payload_after={
            "nomor_resep": nomor_resep,
            "jumlah_obat": len(payload.items),
            "status_kunjungan": kunjungan.status_kunjungan.value,
        },
    )

    await db.commit()

    stmt_load = (
        select(ResepObat)
        .options(selectinload(ResepObat.details))
        .where(ResepObat.id == resep.id)
    )
    resep_loaded = (await db.execute(stmt_load)).scalar_one()

    return ResepResponse.model_validate(resep_loaded)
