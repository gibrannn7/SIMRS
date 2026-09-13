"""Automated test suite for Realtime Queue Engine and WebSocket Broadcaster."""

import asyncio
from datetime import datetime
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.database import Base, get_db
from app.main import app
from app.models import Antrean, Dokter, Kunjungan, Pasien, Poli
from app.models.antrean import StatusPanggilanEnum
from app.models.kunjungan import PenjaminEnum, StatusKunjunganEnum
from app.models.pasien import GolonganDarahEnum, JenisKelaminEnum


def test_antrean_websocket_and_calling_flow():
    """Validates persistent WebSocket connection, ping-pong, patient calling broadcast, and completion."""
    async def _run():
        test_db_url = "sqlite+aiosqlite:///:memory:"
        engine = create_async_engine(test_db_url, echo=False)
        session_factory = async_sessionmaker(
            bind=engine,
            expire_on_commit=False,
            class_=AsyncSession,
        )

        # Create all tables
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)

        now = datetime.now()

        # Seed test patient, clinic, doctor, encounter, and queue
        async with session_factory() as session:
            poli = Poli(
                kode_poli="POL-OBG",
                nama_poli="Poli Kebidanan & Obgyn",
                lokasi_lantai=2,
                is_active=True,
            )
            session.add(poli)
            await session.flush()

            dokter = Dokter(
                kode_dokter="DOC-OBG-01",
                sip_number="SIP/2024/001",
                nama_dokter="dr. Dian Permata, Sp.OG",
                spesialisasi="Obstetri dan Ginekologi",
                poli_id=poli.id,
            )
            session.add(dokter)
            await session.flush()

            pasien = Pasien(
                nomor_rm="260904-0001",
                nik_encrypted="3673012345670001",
                nik_hash="hash_dummy_3673012345670001",
                nama_pasien="Ny. Rahmawati",
                jenis_kelamin=JenisKelaminEnum.P,
                tanggal_lahir=datetime(1992, 8, 15).date(),
                golongan_darah=GolonganDarahEnum.A,
                alamat_domisili="Jl. Bhayangkara No. 5",
            )
            session.add(pasien)
            await session.flush()

            kunjungan = Kunjungan(
                nomor_registrasi="REG-20260904-0001",
                pasien_id=pasien.id,
                poli_id=poli.id,
                dokter_id=dokter.id,
                penjamin=PenjaminEnum.UMUM,
                status_kunjungan=StatusKunjunganEnum.MENUNGGU_TRIAGE,
                created_at=now,
            )
            session.add(kunjungan)
            await session.flush()

            antrean = Antrean(
                kunjungan_id=kunjungan.id,
                kode_awalan="A",
                nomor_urut=1,
                nomor_lengkap="A-001",
                status_panggilan=StatusPanggilanEnum.BELUM,
                created_at=now,
            )
            session.add(antrean)
            await session.commit()
            antrean_id = antrean.id

        # Dependency override
        async def override_get_db():
            async with session_factory() as session:
                try:
                    yield session
                    await session.commit()
                except Exception:
                    await session.rollback()
                    raise
                finally:
                    await session.close()

        from app.api.deps import get_current_user
        from app.models.user import User

        app.dependency_overrides[get_db] = override_get_db
        app.dependency_overrides[get_current_user] = lambda: User(
            id=1,
            username="admin",
            nama_lengkap="Admin Test",
            role="ADM",
            is_active=True,
        )

        try:
            client = TestClient(app)

            # 1. Test WebSocket connection and Handshake
            with client.websocket_connect("/api/v1/antrean/ws") as websocket:
                handshake = websocket.receive_json()
                assert handshake["event"] == "CONNECTED"
                assert "SIMRS-IBUNDA" in handshake["message"]

                # Test Ping-Pong
                websocket.send_text("ping")
                pong_reply = websocket.receive_text()
                assert pong_reply == "pong"

                # 2. Call Patient via REST API
                res_call = client.post(f"/api/v1/antrean/{antrean_id}/panggil")
                assert res_call.status_code == 200
                res_data = res_call.json()
                assert res_data["antrean"]["status_panggilan"] == "PANGGIL_POLI"
                assert res_data["antrean"]["counter_panggilan"] == 1

                # 3. Verify Realtime WebSocket Broadcast received by Smart TV client
                broadcast_msg = websocket.receive_json()
                assert broadcast_msg["event"] == "CALL_PATIENT"
                event_data = broadcast_msg["data"]
                assert event_data["nomor_antrean"] == "A-001"
                assert event_data["nama_poli"] == "Poli Kebidanan & Obgyn"
                assert event_data["nama_dokter"] == "dr. Dian Permata, Sp.OG"
                assert "Ruang Periksa" in event_data["ruang"]

                # 4. Finish Patient Service
                res_finish = client.post(f"/api/v1/antrean/{antrean_id}/selesai")
                assert res_finish.status_code == 200
                assert res_finish.json()["status_panggilan"] == "SELESAI"

                # 5. Verify Finish Event on WebSocket
                finish_msg = websocket.receive_json()
                assert finish_msg["event"] == "FINISH_PATIENT"
                assert finish_msg["data"]["nomor_antrean"] == "A-001"

            # 6. Test GET /api/v1/antrean/hari-ini (Pure JSON List)
            res_today = client.get("/api/v1/antrean/hari-ini")
            assert res_today.status_code == 200
            today_data = res_today.json()
            assert isinstance(today_data, list)
            assert len(today_data) == 1
            assert today_data[0]["nomor_lengkap"] == "A-001"
            assert today_data[0]["status_panggilan"] == "SELESAI"

        finally:
            app.dependency_overrides.clear()
            await engine.dispose()

    asyncio.run(_run())
