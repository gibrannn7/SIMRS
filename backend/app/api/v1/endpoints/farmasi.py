"""Farmasi dan Apotek API Endpoints."""

from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import require_roles
from app.core.database import get_db
from app.models.kunjungan import Kunjungan, StatusKunjunganEnum
from app.models.resep import ResepObat, StatusResepEnum
from app.models.user import User
from app.schemas.resep import ResepResponse, ResepStatusUpdate
from app.services.audit_service import record_audit_trail

router = APIRouter(prefix="/farmasi", tags=["Farmasi & Apotek"])


@router.get(
    "/antrean-resep",
    response_model=List[ResepResponse],
    summary="Daftar Antrean Resep Farmasi",
)
async def get_antrean_resep(
    status_filter: Optional[StatusResepEnum] = Query(
        None, alias="status", description="Filter berdasarkan status resep obat"
    ),
    include_completed: bool = Query(
        False, description="Sertakan resep yang sudah berstatus SELESAI"
    ),
    current_user: User = Depends(require_roles(["PHM", "DOC", "NRS", "ADM"])),
    db: AsyncSession = Depends(get_db),
):
    """
    Retrieves queue of prescriptions for pharmacy dispensing.
    By default returns active prescriptions (excluding SELESAI).
    """
    stmt = (
        select(ResepObat)
        .options(
            selectinload(ResepObat.details),
            selectinload(ResepObat.kunjungan).selectinload(Kunjungan.pasien),
            selectinload(ResepObat.kunjungan).selectinload(Kunjungan.poli),
            selectinload(ResepObat.kunjungan).selectinload(Kunjungan.dokter),
        )
    )
    if status_filter is not None:
        stmt = stmt.where(ResepObat.status_resep == status_filter)
    elif not include_completed:
        stmt = stmt.where(ResepObat.status_resep != StatusResepEnum.SELESAI)

    stmt = stmt.order_by(ResepObat.created_at.desc())
    result = await db.execute(stmt)
    reseps = result.scalars().all()

    response_list: List[ResepResponse] = []
    for r in reseps:
        item = ResepResponse.model_validate(r)
        if r.kunjungan:
            if r.kunjungan.pasien:
                item.nama_pasien = r.kunjungan.pasien.nama_pasien
                item.nomor_rm = r.kunjungan.pasien.nomor_rm
            if r.kunjungan.poli:
                item.nama_poli = r.kunjungan.poli.nama_poli
            if r.kunjungan.dokter:
                item.nama_dokter = r.kunjungan.dokter.nama_dokter
        response_list.append(item)

    return response_list


@router.patch(
    "/resep/{resep_id}/status",
    response_model=ResepResponse,
    summary="Update Status Peracikan / Penyerahan Resep",
)
async def update_status_resep(
    resep_id: int,
    payload: ResepStatusUpdate,
    request: Request,
    current_user: User = Depends(require_roles(["PHM", "ADM"])),
    db: AsyncSession = Depends(get_db),
):
    """
    Updates prescription dispensing status (DIRACIK, SIAP_DIAMBIL, SELESAI).
    When completed (SELESAI), automatically transitions patient encounter status to KASIR.
    Logs cryptographic audit trail.
    """
    stmt = (
        select(ResepObat)
        .options(
            selectinload(ResepObat.details),
            selectinload(ResepObat.kunjungan).selectinload(Kunjungan.pasien),
            selectinload(ResepObat.kunjungan).selectinload(Kunjungan.poli),
            selectinload(ResepObat.kunjungan).selectinload(Kunjungan.dokter),
        )
        .where(ResepObat.id == resep_id)
    )
    resep = (await db.execute(stmt)).scalar_one_or_none()
    if not resep:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Resep obat tidak ditemukan",
        )

    old_status = resep.status_resep.value
    resep.status_resep = payload.status_resep

    if payload.status_resep == StatusResepEnum.SELESAI and resep.kunjungan:
        resep.kunjungan.status_kunjungan = StatusKunjunganEnum.KASIR

    ip_addr = request.client.host if request.client else "127.0.0.1"
    await record_audit_trail(
        db=db,
        user_id=current_user.id,
        ip_address=ip_addr,
        aksi=f"UPDATE_STATUS_RESEP_{payload.status_resep.value}",
        tabel_terdampak="resep_obat",
        record_id=resep.id,
        payload_before={"status_resep": old_status},
        payload_after={"status_resep": payload.status_resep.value},
    )

    await db.commit()
    await db.refresh(resep)

    resp = ResepResponse.model_validate(resep)
    if resep.kunjungan:
        if resep.kunjungan.pasien:
            resp.nama_pasien = resep.kunjungan.pasien.nama_pasien
            resp.nomor_rm = resep.kunjungan.pasien.nomor_rm
        if resep.kunjungan.poli:
            resp.nama_poli = resep.kunjungan.poli.nama_poli
        if resep.kunjungan.dokter:
            resp.nama_dokter = resep.kunjungan.dokter.nama_dokter
    return resp
