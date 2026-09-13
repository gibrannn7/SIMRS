"""Automated End-to-End Test Suite for RME, E-Resep, Farmasi, and Cryptographic Audit Trail."""

import asyncio
from datetime import date
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.database import Base, get_db
from app.core.security import get_password_hash
from app.main import app
from app.models.audit_trail import AuditTrail
from app.models.dokter import Dokter
from app.models.kunjungan import Kunjungan, StatusKunjunganEnum
from app.models.pasien import Pasien
from app.models.poli import Poli
from app.models.resep import BentukSediaanEnum, ResepObat, StatusResepEnum
from app.models.user import User
from app.services.satusehat_service import satusehat_service


def setup_test_engine():
    """Sets up an in-memory SQLite database and session factory for isolated testing."""
    test_db_url = "sqlite+aiosqlite:///:memory:"
    engine = create_async_engine(test_db_url, echo=False)
    session_factory = async_sessionmaker(
        bind=engine,
        expire_on_commit=False,
        class_=AsyncSession,
    )
    return engine, session_factory


async def seed_test_database(session_factory):
    """Populates test database with initial poli, dokter, and user accounts."""
    async with session_factory() as session:
        poli_obgyn = Poli(
            kode_poli="POL-OBG",
            ihs_location_id="loc-obgyn-01",
            nama_poli="Poli Kebidanan & Obgyn",
            lokasi_lantai=2,
            is_active=True,
        )
        session.add(poli_obgyn)
        await session.flush()

        dokter_obgyn = Dokter(
            kode_dokter="DOC-OBG-01",
            sip_number="SIP/2024/001",
            nama_dokter="dr. Dian Permata, Sp.OG",
            spesialisasi="Obstetri dan Ginekologi",
            poli_id=poli_obgyn.id,
            ihs_practitioner="10002345678",
        )
        session.add(dokter_obgyn)

        users = [
            User(
                username="admin",
                hashed_password=get_password_hash("Admin123!"),
                nama_lengkap="Admisi Staf",
                role="ADM",
                is_active=True,
            ),
            User(
                username="perawat",
                hashed_password=get_password_hash("Perawat123!"),
                nama_lengkap="Ns. Siti Rahayu, S.Kep",
                role="NRS",
                is_active=True,
            ),
            User(
                username="dokter",
                hashed_password=get_password_hash("Dokter123!"),
                nama_lengkap="dr. Dian Permata, Sp.OG",
                role="DOC",
                is_active=True,
            ),
            User(
                username="farmasi",
                hashed_password=get_password_hash("Farmasi123!"),
                nama_lengkap="apt. Budi Santoso, S.Farm",
                role="PHM",
                is_active=True,
            ),
        ]
        session.add_all(users)
        await session.commit()


def test_auth_and_rbac_flow():
    """Validates login credentials, JWT issuance, profile inspection, and RBAC enforcement."""
    async def _run():
        engine, session_factory = setup_test_engine()
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)

        await seed_test_database(session_factory)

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

        app.dependency_overrides[get_db] = override_get_db

        try:
            client = TestClient(app)

            # 1. Failed login with wrong password
            res_bad_pw = client.post(
                "/api/v1/auth/login",
                json={"username": "perawat", "password": "WrongPassword!"},
            )
            assert res_bad_pw.status_code == 401

            # 2. Failed login with unknown user
            res_bad_user = client.post(
                "/api/v1/auth/login",
                json={"username": "unknown_user", "password": "AnyPassword1!"},
            )
            assert res_bad_user.status_code == 401

            # 3. Successful login as perawat
            res_login_nrs = client.post(
                "/api/v1/auth/login",
                json={"username": "perawat", "password": "Perawat123!"},
            )
            assert res_login_nrs.status_code == 200
            token_nrs = res_login_nrs.json()["access_token"]
            assert res_login_nrs.json()["user_info"]["role"] == "NRS"

            # 4. Successful login as dokter
            res_login_doc = client.post(
                "/api/v1/auth/login",
                json={"username": "dokter", "password": "Dokter123!"},
            )
            assert res_login_doc.status_code == 200
            token_doc = res_login_doc.json()["access_token"]
            assert res_login_doc.json()["user_info"]["role"] == "DOC"

            # 5. Successful login as farmasi
            res_login_phm = client.post(
                "/api/v1/auth/login",
                json={"username": "farmasi", "password": "Farmasi123!"},
            )
            assert res_login_phm.status_code == 200
            token_phm = res_login_phm.json()["access_token"]
            assert res_login_phm.json()["user_info"]["role"] == "PHM"

            # 6. Verify /auth/me for each user
            res_me_nrs = client.get(
                "/api/v1/auth/me",
                headers={"Authorization": f"Bearer {token_nrs}"},
            )
            assert res_me_nrs.status_code == 200
            assert res_me_nrs.json()["username"] == "perawat"
            assert res_me_nrs.json()["role"] == "NRS"

            # 7. RBAC Check: Nurse trying to submit doctor assessment -> 403 Forbidden
            res_rbac_doc = client.post(
                "/api/v1/rekam-medis/1/asesmen",
                json={
                    "keluhan_utama": "Mules teratur",
                    "diagnosis_icd10_primer": "O80.0",
                },
                headers={"Authorization": f"Bearer {token_nrs}"},
            )
            assert res_rbac_doc.status_code == 403

            # 8. RBAC Check: Doctor trying to update pharmacy dispensing status -> 403 Forbidden
            res_rbac_phm = client.patch(
                "/api/v1/farmasi/resep/1/status",
                json={"status_resep": "DIRACIK"},
                headers={"Authorization": f"Bearer {token_doc}"},
            )
            assert res_rbac_phm.status_code == 403

            # 9. Unauthenticated request -> 401 Unauthorized
            res_no_auth = client.post(
                "/api/v1/rekam-medis/1/triage",
                json={"sistole": 120, "diastole": 80},
            )
            assert res_no_auth.status_code == 401

            # 10. Self Change Password: wrong old password -> 400
            res_cp_wrong = client.post(
                "/api/v1/auth/change-password",
                json={"old_password": "WrongPassword!", "new_password": "PerawatBaru123!"},
                headers={"Authorization": f"Bearer {token_nrs}"},
            )
            assert res_cp_wrong.status_code == 400

            # 11. Self Change Password: valid change -> 200
            res_cp_ok = client.post(
                "/api/v1/auth/change-password",
                json={"old_password": "Perawat123!", "new_password": "PerawatBaru123!"},
                headers={"Authorization": f"Bearer {token_nrs}"},
            )
            assert res_cp_ok.status_code == 200

            # 12. Login with new password succeeds
            res_login_new_pw = client.post(
                "/api/v1/auth/login",
                json={"username": "perawat", "password": "PerawatBaru123!"},
            )
            assert res_login_new_pw.status_code == 200

            # 13. Non-admin reset password -> 403 Forbidden
            res_reset_forbidden = client.post(
                "/api/v1/auth/reset-password/2",
                headers={"Authorization": f"Bearer {token_nrs}"},
            )
            assert res_reset_forbidden.status_code == 403

            # 14. Admin logs in and resets user password
            res_login_adm = client.post(
                "/api/v1/auth/login",
                json={"username": "admin", "password": "Admin123!"},
            )
            assert res_login_adm.status_code == 200
            token_adm = res_login_adm.json()["access_token"]

            # Admin lists users
            res_users = client.get(
                "/api/v1/auth/users",
                headers={"Authorization": f"Bearer {token_adm}"},
            )
            assert res_users.status_code == 200
            assert len(res_users.json()) >= 4

            # Admin resets user 2
            res_reset_ok = client.post(
                "/api/v1/auth/reset-password/2",
                headers={"Authorization": f"Bearer {token_adm}"},
            )
            assert res_reset_ok.status_code == 200
            assert res_reset_ok.json()["temporary_password"] == "Ibunda2026!"

            # Login as perawat with default password works
            res_login_reset = client.post(
                "/api/v1/auth/login",
                json={"username": "perawat", "password": "Ibunda2026!"},
            )
            assert res_login_reset.status_code == 200

        finally:
            app.dependency_overrides.clear()
            await engine.dispose()

    asyncio.run(_run())


def test_full_clinical_workflow_and_audit_trail_chain():
    """
    Validates complete clinical path:
    Patient Registration -> Admission -> Nurse Triage -> Doctor SOAP & Partograf ->
    E-Prescription -> Pharmacy Dispensing -> Cashier -> Immutable SHA-256 Audit Trail.
    """
    async def _run():
        engine, session_factory = setup_test_engine()
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)

        await seed_test_database(session_factory)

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

        app.dependency_overrides[get_db] = override_get_db

        try:
            with patch.object(
                satusehat_service,
                "get_patient_by_nik",
                new_callable=AsyncMock,
                return_value={"id": "P02280547535"},
            ):
                client = TestClient(app)

                # Tokens for different roles
                res_nrs = client.post("/api/v1/auth/login", json={"username": "perawat", "password": "Perawat123!"})
                token_nrs = res_nrs.json()["access_token"]

                res_doc = client.post("/api/v1/auth/login", json={"username": "dokter", "password": "Dokter123!"})
                token_doc = res_doc.json()["access_token"]

                res_phm = client.post("/api/v1/auth/login", json={"username": "farmasi", "password": "Farmasi123!"})
                token_phm = res_phm.json()["access_token"]

                # Step 1: Register Patient
                reg_res = client.post(
                    "/api/v1/pasien/register",
                    json={
                        "nik": "3673012345670002",
                        "nama_pasien": "Dewi Sartika",
                        "jenis_kelamin": "P",
                        "tanggal_lahir": "1998-08-15",
                        "golongan_darah": "A",
                        "no_telepon": "081298765432",
                        "alamat_domisili": "Kec. Kasemen, Kota Serang",
                    },
                )
                assert reg_res.status_code == 201
                pasien_id = reg_res.json()["id"]

                # Step 2: Admission to Obgyn Clinic
                adm_res = client.post(
                    f"/api/v1/pasien/{pasien_id}/admisi",
                    json={
                        "poli_id": 1,
                        "dokter_id": 1,
                        "penjamin": "BPJS",
                        "nomor_sep": "SEP-2026-0009",
                    },
                )
                assert adm_res.status_code == 201
                kunjungan_id = adm_res.json()["id"]
                assert adm_res.json()["status_kunjungan"] == "MENUNGGU_TRIAGE"

                # Step 3: Nurse Triage
                triage_payload = {
                    "keluhan_utama": "Mules dan his teratur sejak pukul 03.00 WIB",
                    "sistole": 120,
                    "diastole": 80,
                    "suhu_tubuh": 36.7,
                    "nadi": 80,
                    "pernapasan": 20,
                    "berat_badan": 65.0,
                    "tinggi_badan": 158.0,
                }
                res_triage = client.post(
                    f"/api/v1/rekam-medis/{kunjungan_id}/triage",
                    json=triage_payload,
                    headers={"Authorization": f"Bearer {token_nrs}"},
                )
                assert res_triage.status_code == 200, res_triage.text
                triage_data = res_triage.json()
                assert triage_data["sistole"] == 120
                assert triage_data["diastole"] == 80
                assert float(triage_data["suhu_tubuh"]) == 36.7

                # Verify Kunjungan status is now MENUNGGU_DOKTER
                async with session_factory() as check_session:
                    kunj = await check_session.get(Kunjungan, kunjungan_id)
                    assert kunj.status_kunjungan == StatusKunjunganEnum.MENUNGGU_DOKTER

                # Step 4: Doctor SOAP Assessment & Obgyn Partograph
                asesmen_payload = {
                    "keluhan_utama": "Mules teratur, lendir darah keluar pervaginam",
                    "riwayat_penyakit": "G2P1A0 hamil 39 minggu inpartu kala 1 fase aktif",
                    "diagnosis_icd10_primer": "O80.0",
                    "diagnosis_icd10_sekunder": ["Z37.0"],
                    "tindakan_icd9": ["73.59"],
                    "catatan_klinis": "Observasi partograf fase aktif tiap 30 menit",
                    "partograf_data": {
                        "pembukaan_serviks_cm": 6,
                        "penurunan_kepala": "3/5",
                        "djj_bpm": 140,
                        "kontraksi_frekuensi": 3,
                        "kontraksi_durasi_detik": 40,
                    },
                }
                res_asesmen = client.post(
                    f"/api/v1/rekam-medis/{kunjungan_id}/asesmen",
                    json=asesmen_payload,
                    headers={"Authorization": f"Bearer {token_doc}"},
                )
                assert res_asesmen.status_code == 200, res_asesmen.text
                asesmen_data = res_asesmen.json()
                assert asesmen_data["diagnosis_icd10_primer"] == "O80.0"
                assert asesmen_data["partograf_data"]["pembukaan_serviks_cm"] == 6

                # Verify Kunjungan status is now DIPERIKSA
                async with session_factory() as check_session:
                    kunj = await check_session.get(Kunjungan, kunjungan_id)
                    assert kunj.status_kunjungan == StatusKunjunganEnum.DIPERIKSA

                # Step 5: Check Patient Medical History Timeline
                res_timeline = client.get(
                    f"/api/v1/rekam-medis/riwayat/{pasien_id}",
                    headers={"Authorization": f"Bearer {token_doc}"},
                )
                assert res_timeline.status_code == 200
                timeline_data = res_timeline.json()
                assert len(timeline_data) == 1
                assert timeline_data[0]["kunjungan_id"] == kunjungan_id
                assert timeline_data[0]["diagnosis_icd10_primer"] == "O80.0"
                assert timeline_data[0]["partograf_data"]["djj_bpm"] == 140

                # Step 6: Doctor Issues E-Prescription
                resep_payload = {
                    "items": [
                        {
                            "nama_obat": "Amoxicillin 500 mg",
                            "bentuk_sediaan": "TABLET",
                            "jumlah": 15,
                            "aturan_pakai": "3x1 tablet sesudah makan",
                            "iterasi": 0,
                        },
                        {
                            "nama_obat": "Asam Mefenamat 500 mg",
                            "bentuk_sediaan": "TABLET",
                            "jumlah": 10,
                            "aturan_pakai": "3x1 tablet bila nyeri",
                            "iterasi": 0,
                        },
                    ]
                }
                res_resep = client.post(
                    f"/api/v1/rekam-medis/{kunjungan_id}/resep",
                    json=resep_payload,
                    headers={"Authorization": f"Bearer {token_doc}"},
                )
                assert res_resep.status_code == 201, res_resep.text
                resep_data = res_resep.json()
                resep_id = resep_data["id"]
                assert resep_data["nomor_resep"].startswith("RSP-")
                assert resep_data["status_resep"] == "MENUNGGU_VERIFIKASI"
                assert len(resep_data["details"]) == 2

                # Verify Kunjungan status is now FARMASI
                async with session_factory() as check_session:
                    kunj = await check_session.get(Kunjungan, kunjungan_id)
                    assert kunj.status_kunjungan == StatusKunjunganEnum.FARMASI

                # Step 7: Pharmacy Queue Inspection
                res_queue = client.get(
                    "/api/v1/farmasi/antrean-resep",
                    headers={"Authorization": f"Bearer {token_phm}"},
                )
                assert res_queue.status_code == 200
                queue_items = res_queue.json()
                assert len(queue_items) >= 1
                assert any(r["id"] == resep_id for r in queue_items)

                # Step 8: Pharmacy Dispensing Status Transitions
                # 8a: DIRACIK
                res_diracik = client.patch(
                    f"/api/v1/farmasi/resep/{resep_id}/status",
                    json={"status_resep": "DIRACIK"},
                    headers={"Authorization": f"Bearer {token_phm}"},
                )
                assert res_diracik.status_code == 200
                assert res_diracik.json()["status_resep"] == "DIRACIK"

                # 8b: SIAP_DIAMBIL
                res_siap = client.patch(
                    f"/api/v1/farmasi/resep/{resep_id}/status",
                    json={"status_resep": "SIAP_DIAMBIL"},
                    headers={"Authorization": f"Bearer {token_phm}"},
                )
                assert res_siap.status_code == 200
                assert res_siap.json()["status_resep"] == "SIAP_DIAMBIL"

                # 8c: SELESAI (Dispensed to patient) -> Transitions Kunjungan to KASIR
                res_selesai = client.patch(
                    f"/api/v1/farmasi/resep/{resep_id}/status",
                    json={"status_resep": "SELESAI"},
                    headers={"Authorization": f"Bearer {token_phm}"},
                )
                assert res_selesai.status_code == 200
                assert res_selesai.json()["status_resep"] == "SELESAI"

                # Verify Kunjungan status has transitioned to KASIR
                async with session_factory() as check_session:
                    kunj = await check_session.get(Kunjungan, kunjungan_id)
                    assert kunj.status_kunjungan == StatusKunjunganEnum.KASIR

                # Step 9: Verify Cryptographic Audit Trail Hash Chaining
                async with session_factory() as check_session:
                    stmt_audit = select(AuditTrail).order_by(AuditTrail.id.asc())
                    result_audit = await check_session.execute(stmt_audit)
                    audit_records = result_audit.scalars().all()

                    assert len(audit_records) >= 6
                    # Verify each entry's previous_hash matches the previous record's current_hash
                    for i in range(1, len(audit_records)):
                        prev_rec = audit_records[i - 1]
                        curr_rec = audit_records[i]
                        assert (
                            curr_rec.previous_hash == prev_rec.current_hash
                        ), f"Hash chain broken between record {prev_rec.id} and {curr_rec.id}"

                # Step 10: Verify Real Aggregate Dashboard Endpoint
                res_dashboard = client.get(
                    "/api/v1/dashboard/rekap",
                    headers={"Authorization": f"Bearer {token_doc}"},
                )
                assert res_dashboard.status_code == 200
                dash_data = res_dashboard.json()
                assert "ringkasan" in dash_data
                assert dash_data["ringkasan"]["total_kunjungan"] >= 1
                assert "distribusi_poli" in dash_data
                assert "rasio_penjamin" in dash_data
                assert "top_diagnosis" in dash_data
                assert len(dash_data["top_diagnosis"]) >= 1
                assert dash_data["top_diagnosis"][0]["kode_icd"] == "O80.0"

        finally:
            app.dependency_overrides.clear()
            await engine.dispose()

    asyncio.run(_run())
