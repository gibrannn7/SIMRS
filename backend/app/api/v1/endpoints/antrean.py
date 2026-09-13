"""Antrean and Realtime Smart TV Display Endpoints."""

import logging
from datetime import datetime
from typing import Any, Dict, List, Optional
from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
    WebSocket,
    WebSocketDisconnect,
    status,
)
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import require_roles
from app.core.database import get_db
from app.models.antrean import Antrean, StatusPanggilanEnum
from app.models.dokter import Dokter
from app.models.kunjungan import Kunjungan, StatusKunjunganEnum
from app.models.pasien import Pasien
from app.models.poli import Poli
from app.models.user import User
from app.schemas.antrean import AntreanResponse
from app.services.queue_service import queue_manager

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/antrean", tags=["Mesin Antrean & Display"])


@router.get(
    "/hari-ini",
    response_model=List[AntreanResponse],
    summary="Daftar Antrean Hari Ini",
)
async def get_antrean_hari_ini(
    poli_id: Optional[int] = Query(None, description="Filter berdasarkan ID Poliklinik"),
    status_panggilan: Optional[StatusPanggilanEnum] = Query(
        None, description="Filter status panggilan"
    ),
    db: AsyncSession = Depends(get_db),
):
    """
    Returns today's queues across clinics, populated with patient names, clinic, and doctor info.
    """
    now = datetime.now()
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)

    stmt = (
        select(Antrean)
        .join(Kunjungan, Antrean.kunjungan_id == Kunjungan.id)
        .options(
            selectinload(Antrean.kunjungan).selectinload(Kunjungan.poli),
            selectinload(Antrean.kunjungan).selectinload(Kunjungan.dokter),
            selectinload(Antrean.kunjungan).selectinload(Kunjungan.pasien),
        )
        .where(Antrean.created_at >= today_start)
    )

    if poli_id:
        stmt = stmt.where(Kunjungan.poli_id == poli_id)
    if status_panggilan:
        stmt = stmt.where(Antrean.status_panggilan == status_panggilan)

    stmt = stmt.order_by(Antrean.kode_awalan, Antrean.nomor_urut)
    result = await db.execute(stmt)
    items = result.scalars().all()

    response_data: List[AntreanResponse] = []
    for a in items:
        k = a.kunjungan
        item = AntreanResponse(
            id=a.id,
            kunjungan_id=a.kunjungan_id,
            nomor_lengkap=a.nomor_lengkap,
            kode_awalan=a.kode_awalan,
            nomor_urut=a.nomor_urut,
            status_panggilan=a.status_panggilan,
            counter_panggilan=a.counter_panggilan,
            waktu_panggil=a.waktu_panggil,
            created_at=a.created_at,
            nama_pasien=k.pasien.nama_pasien if k and k.pasien else None,
            nomor_rm=k.pasien.nomor_rm if k and k.pasien else None,
            nama_poli=k.poli.nama_poli if k and k.poli else None,
            nama_dokter=k.dokter.nama_dokter if k and k.dokter else None,
        )
        response_data.append(item)

    return response_data


@router.post(
    "/{antrean_id}/panggil",
    summary="Panggil Pasien ke Ruang Periksa",
)
async def panggil_pasien(
    antrean_id: int,
    current_user: User = Depends(require_roles(["ADM", "DOC", "NRS", "PHM", "CSH", "ROOT"])),
    db: AsyncSession = Depends(get_db),
):
    """
    Updates queue status to PANGGIL_POLI, records call timestamp, increments call counter,
    and broadcasts CALL_PATIENT event to Smart TV displays via WebSockets.
    """
    stmt = (
        select(Antrean)
        .options(
            selectinload(Antrean.kunjungan).selectinload(Kunjungan.poli),
            selectinload(Antrean.kunjungan).selectinload(Kunjungan.dokter),
            selectinload(Antrean.kunjungan).selectinload(Kunjungan.pasien),
        )
        .where(Antrean.id == antrean_id)
    )
    result = await db.execute(stmt)
    antrean = result.scalar_one_or_none()

    if not antrean:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Antrean dengan ID {antrean_id} tidak ditemukan",
        )

    now = datetime.now()
    antrean.status_panggilan = StatusPanggilanEnum.PANGGIL_POLI
    antrean.waktu_panggil = now
    antrean.counter_panggilan += 1

    if antrean.kunjungan:
        antrean.kunjungan.status_kunjungan = StatusKunjunganEnum.DIPERIKSA

    await db.commit()
    await db.refresh(antrean)

    kunjungan = antrean.kunjungan
    nama_poli = kunjungan.poli.nama_poli if kunjungan and kunjungan.poli else "Poli"
    lantai = kunjungan.poli.lokasi_lantai if kunjungan and kunjungan.poli else 1
    nama_dokter = (
        kunjungan.dokter.nama_dokter if kunjungan and kunjungan.dokter else "Dokter Pemeriksa"
    )

    # Broadcast event adhering to BLUEPRINT.md Section 5.1 specification
    broadcast_event = {
        "event": "CALL_PATIENT",
        "data": {
            "antrean_id": antrean.id,
            "nomor_antrean": antrean.nomor_lengkap,
            "nama_poli": nama_poli,
            "ruang": f"Ruang Periksa Lantai {lantai}",
            "nama_dokter": nama_dokter,
            "counter_panggilan": antrean.counter_panggilan,
            "waktu_panggil": now.isoformat(),
        },
    }

    await queue_manager.broadcast(broadcast_event)

    return {
        "message": f"Panggilan untuk antrean {antrean.nomor_lengkap} berhasil disiarkan",
        "antrean": {
            "id": antrean.id,
            "nomor_lengkap": antrean.nomor_lengkap,
            "status_panggilan": antrean.status_panggilan.value,
            "counter_panggilan": antrean.counter_panggilan,
            "waktu_panggil": antrean.waktu_panggil.isoformat() if antrean.waktu_panggil else None,
        },
    }


@router.post(
    "/{antrean_id}/selesai",
    summary="Selesaikan Layanan Antrean",
)
async def selesaikan_antrean(
    antrean_id: int,
    current_user: User = Depends(require_roles(["ADM", "DOC", "NRS", "PHM", "CSH", "ROOT"])),
    db: AsyncSession = Depends(get_db),
):
    """
    Marks patient encounter as finished at the clinic and advances workflow.
    """
    stmt = (
        select(Antrean)
        .options(selectinload(Antrean.kunjungan))
        .where(Antrean.id == antrean_id)
    )
    result = await db.execute(stmt)
    antrean = result.scalar_one_or_none()

    if not antrean:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Antrean dengan ID {antrean_id} tidak ditemukan",
        )

    antrean.status_panggilan = StatusPanggilanEnum.SELESAI
    if antrean.kunjungan:
        antrean.kunjungan.status_kunjungan = StatusKunjunganEnum.FARMASI

    await db.commit()

    broadcast_event = {
        "event": "FINISH_PATIENT",
        "data": {
            "antrean_id": antrean.id,
            "nomor_antrean": antrean.nomor_lengkap,
        },
    }
    await queue_manager.broadcast(broadcast_event)

    return {
        "message": f"Antrean {antrean.nomor_lengkap} selesai dilayani",
        "antrean_id": antrean.id,
        "status_panggilan": antrean.status_panggilan.value,
    }


@router.websocket("/ws")
async def websocket_antrean_endpoint(websocket: WebSocket):
    """
    Persistent WebSocket connection for Smart TV waiting room displays and monitoring kiosks.
    Streams real-time CALL_PATIENT audio/visual events.
    """
    await queue_manager.connect(websocket)
    try:
        # Send initial handshake
        await websocket.send_json(
            {
                "event": "CONNECTED",
                "message": "Terhubung ke WebSocket Antrean Smart TV SIMRS-IBUNDA",
                "timestamp": datetime.now().isoformat(),
            }
        )
        # Keep connection open and process any incoming ping/pong
        while True:
            text = await websocket.receive_text()
            # Respond to ping
            if text == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        queue_manager.disconnect(websocket)
    except Exception as exc:
        logger.warning("WebSocket exception: %s", exc)
        queue_manager.disconnect(websocket)
