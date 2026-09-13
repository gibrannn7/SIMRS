"""Master Pasien and Admission API Endpoints."""

import hashlib
from datetime import datetime, timezone
from typing import Optional
from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    HTTPException,
    Query,
    Request,
    status,
)
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.security import hash_search_token
from app.models.antrean import Antrean, StatusPanggilanEnum
from app.models.audit_trail import AuditTrail
from app.models.dokter import Dokter
from app.models.kunjungan import Kunjungan, StatusKunjunganEnum
from app.models.pasien import GolonganDarahEnum, Pasien
from app.models.poli import Poli
from app.schemas.antrean import AntreanResponse
from app.schemas.kunjungan import KunjunganCreate, KunjunganResponse
from app.schemas.pasien import (
    PasienCreate,
    PasienResponse,
    PasienSearchResult,
)
from app.services.audit_service import record_audit_trail
from app.services.satusehat_service import satusehat_service

router = APIRouter(prefix="/pasien", tags=["Master Pasien"])


def _map_queue_prefix(kode_poli: str) -> str:
    """Maps hospital clinic code to queue prefix (A: Obgyn, B: Anak, C: Umum, D: Bedah, G: IGD)."""
    kp = kode_poli.upper()
    if "OBG" in kp:
        return "A"
    if "ANA" in kp:
        return "B"
    if "UMU" in kp:
        return "C"
    if "BED" in kp:
        return "D"
    if "IGD" in kp:
        return "G"
    return "C"


async def _sync_encounter_background(
    nomor_registrasi: str,
    ihs_patient_id: str,
    nama_pasien: str,
    ihs_practitioner_id: str,
    nama_dokter: str,
    ihs_location_id: str,
    nama_poli: str,
) -> None:
    """Background task to sync encounter to SATUSEHAT without slowing down patient admission."""
    try:
        payload = satusehat_service.build_rawat_jalan_encounter_payload(
            nomor_registrasi=nomor_registrasi,
            ihs_patient_id=ihs_patient_id,
            nama_pasien=nama_pasien,
            ihs_practitioner_id=ihs_practitioner_id,
            nama_dokter=nama_dokter,
            ihs_location_id=ihs_location_id,
            nama_poli=nama_poli,
        )
        await satusehat_service.create_encounter(payload)
    except Exception:
        # Avoid crashing background worker on network or credentials issues
        pass


@router.post(
    "/register",
    response_model=PasienResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Registrasi Pasien Baru",
)
async def register_pasien(
    payload: PasienCreate,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    """
    Registers a new patient or returns existing record if NIK is already registered.
    Generates unique Medical Record Number (YYMMDD-XXXX), transparently encrypts sensitive fields,
    and queries SATUSEHAT asynchronously for IHS number assignment.
    """
    nik_hash = hash_search_token(payload.nik)

    # 1. Check for existing patient by NIK hash
    stmt_check = select(Pasien).where(Pasien.nik_hash == nik_hash)
    result_check = await db.execute(stmt_check)
    existing_pasien = result_check.scalar_one_or_none()
    if existing_pasien:
        return existing_pasien

    # 2. Generate Medical Record Number (Format: YYMMDD-XXXX)
    now = datetime.now()
    date_prefix = now.strftime("%y%m%d")
    stmt_count = select(func.count(Pasien.id)).where(
        Pasien.nomor_rm.like(f"{date_prefix}-%")
    )
    count_today = (await db.execute(stmt_count)).scalar() or 0
    nomor_rm = f"{date_prefix}-{count_today + 1:04d}"

    # 3. Asynchronously query SATUSEHAT for IHS Number (Fault-Tolerant)
    ihs_number: Optional[str] = None
    patient_resource = await satusehat_service.get_patient_by_nik(payload.nik)
    if patient_resource and "id" in patient_resource:
        ihs_number = patient_resource["id"]

    # 4. Create and persist patient record
    new_pasien = Pasien(
        nomor_rm=nomor_rm,
        nik_encrypted=payload.nik,
        nik_hash=nik_hash,
        no_bpjs_encrypted=payload.no_bpjs,
        no_bpjs_hash=hash_search_token(payload.no_bpjs) if payload.no_bpjs else None,
        nama_pasien=payload.nama_pasien.strip(),
        jenis_kelamin=payload.jenis_kelamin,
        tanggal_lahir=payload.tanggal_lahir,
        golongan_darah=payload.golongan_darah or GolonganDarahEnum.TIDAK_TAHU,
        no_telepon=payload.no_telepon,
        alamat_domisili=payload.alamat_domisili.strip(),
        ihs_number=ihs_number,
    )
    db.add(new_pasien)
    await db.flush()

    # 5. Record audit trail
    ip_addr = request.client.host if request.client else "127.0.0.1"
    await record_audit_trail(
        db=db,
        user_id=1,
        ip_address=ip_addr,
        aksi="REGISTER_PASIEN",
        tabel_terdampak="pasien",
        record_id=new_pasien.id,
        payload_before=None,
        payload_after={
            "nomor_rm": nomor_rm,
            "nama_pasien": payload.nama_pasien,
            "ihs_number": ihs_number,
        },
    )
    await db.commit()
    await db.refresh(new_pasien)

    return new_pasien


@router.get(
    "/search",
    response_model=PasienSearchResult,
    summary="Pencarian Cepat Pasien",
)
async def search_pasien(
    nik: Optional[str] = Query(None, description="Pencarian berbasis NIK 16 digit"),
    nama: Optional[str] = Query(None, description="Pencarian berbasis Nama pasien"),
    db: AsyncSession = Depends(get_db),
):
    """
    Searches patient records using SHA-256 indexed blind hash (for NIK) or ILIKE pattern (for Name).
    """
    if not nik and not nama:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Harap masukkan NIK atau Nama pasien sebagai parameter pencarian",
        )

    filters = []
    if nik and nik.strip():
        filters.append(Pasien.nik_hash == hash_search_token(nik.strip()))
    if nama and nama.strip():
        filters.append(Pasien.nama_pasien.ilike(f"%{nama.strip()}%"))

    stmt = select(Pasien).where(or_(*filters)).order_by(Pasien.created_at.desc()).limit(50)
    result = await db.execute(stmt)
    pasiens = result.scalars().all()

    return PasienSearchResult(
        total=len(pasiens),
        data=[PasienResponse.model_validate(p) for p in pasiens],
    )


@router.post(
    "/{pasien_id}/admisi",
    response_model=KunjunganResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Admisi Kunjungan & Tiket Antrean Poli",
)
async def admisi_kunjungan(
    pasien_id: int,
    payload: KunjunganCreate,
    background_tasks: BackgroundTasks,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    """
    Admits a patient to a specific clinic and doctor, generates encounter registration number,
    allocates today's sequential queue number, and schedules SATUSEHAT Encounter synchronization.
    """
    # 1. Validate entities exist
    pasien = await db.get(Pasien, pasien_id)
    if not pasien:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Pasien dengan ID {pasien_id} tidak ditemukan",
        )

    poli = await db.get(Poli, payload.poli_id)
    if not poli:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Poliklinik dengan ID {payload.poli_id} tidak ditemukan",
        )

    dokter = await db.get(Dokter, payload.dokter_id)
    if not dokter:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Dokter dengan ID {payload.dokter_id} tidak ditemukan",
        )

    # 2. Generate encounter registration number (Format: REG-YYYYMMDD-XXXX)
    now = datetime.now()
    today_str = now.strftime("%Y%m%d")
    reg_prefix = f"REG-{today_str}-"
    stmt_reg_count = select(func.count(Kunjungan.id)).where(
        Kunjungan.nomor_registrasi.like(f"{reg_prefix}%")
    )
    reg_count = (await db.execute(stmt_reg_count)).scalar() or 0
    nomor_registrasi = f"{reg_prefix}{reg_count + 1:04d}"

    # 3. Create Kunjungan entity
    kunjungan = Kunjungan(
        nomor_registrasi=nomor_registrasi,
        pasien_id=pasien_id,
        poli_id=payload.poli_id,
        dokter_id=payload.dokter_id,
        penjamin=payload.penjamin,
        nomor_sep=payload.nomor_sep,
        status_kunjungan=StatusKunjunganEnum.MENUNGGU_TRIAGE,
        created_at=now,
    )
    db.add(kunjungan)
    await db.flush()

    # 4. Generate Antrean Ticket
    kode_awalan = _map_queue_prefix(poli.kode_poli)
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    stmt_q_count = select(func.count(Antrean.id)).where(
        Antrean.kode_awalan == kode_awalan,
        Antrean.created_at >= today_start,
    )
    queue_count = (await db.execute(stmt_q_count)).scalar() or 0
    nomor_urut = queue_count + 1
    nomor_lengkap = f"{kode_awalan}-{nomor_urut:03d}"

    antrean = Antrean(
        kunjungan_id=kunjungan.id,
        kode_awalan=kode_awalan,
        nomor_urut=nomor_urut,
        nomor_lengkap=nomor_lengkap,
        status_panggilan=StatusPanggilanEnum.BELUM,
        created_at=now,
    )
    db.add(antrean)
    await db.flush()

    # 5. Background sync to SATUSEHAT if identifiers are present
    if (
        pasien.ihs_number
        and poli.ihs_location_id
        and dokter.ihs_practitioner
    ):
        background_tasks.add_task(
            _sync_encounter_background,
            nomor_registrasi=nomor_registrasi,
            ihs_patient_id=pasien.ihs_number,
            nama_pasien=pasien.nama_pasien,
            ihs_practitioner_id=dokter.ihs_practitioner,
            nama_dokter=dokter.nama_dokter,
            ihs_location_id=poli.ihs_location_id,
            nama_poli=poli.nama_poli,
        )

    # 6. Record Cryptographic Audit Trail
    ip_addr = request.client.host if request.client else "127.0.0.1"
    await record_audit_trail(
        db=db,
        user_id=1,
        ip_address=ip_addr,
        aksi="ADMISI_KUNJUNGAN",
        tabel_terdampak="kunjungan",
        record_id=kunjungan.id,
        payload_before=None,
        payload_after={
            "nomor_registrasi": nomor_registrasi,
            "nomor_lengkap_antrean": nomor_lengkap,
            "poli": poli.nama_poli,
            "dokter": dokter.nama_dokter,
        },
    )
    await db.commit()

    # Load with relationship for response
    stmt_load = (
        select(Kunjungan)
        .options(selectinload(Kunjungan.antrean))
        .where(Kunjungan.id == kunjungan.id)
    )
    loaded_kunjungan = (await db.execute(stmt_load)).scalar_one()

    return loaded_kunjungan


@router.get(
    "/referensi",
    summary="Daftar Referensi Poli dan Dokter untuk Admisi",
)
async def get_referensi_admisi(
    db: AsyncSession = Depends(get_db),
):
    """
    Returns active poliklinik and doctors for admission form dropdowns.
    """
    stmt_poli = select(Poli).where(Poli.is_active == True).order_by(Poli.id.asc())
    poli_list = (await db.execute(stmt_poli)).scalars().all()

    stmt_dokter = select(Dokter).order_by(Dokter.id.asc())
    dokter_list = (await db.execute(stmt_dokter)).scalars().all()

    return {
        "poli": [
            {
                "id": p.id,
                "kode_poli": p.kode_poli,
                "nama_poli": p.nama_poli,
                "lokasi_lantai": p.lokasi_lantai,
                "ihs_location_id": p.ihs_location_id,
            }
            for p in poli_list
        ],
        "dokter": [
            {
                "id": d.id,
                "kode_dokter": d.kode_dokter,
                "nama_dokter": d.nama_dokter,
                "spesialisasi": d.spesialisasi,
                "poli_id": d.poli_id,
            }
            for d in dokter_list
        ],
    }
