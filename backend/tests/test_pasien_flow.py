"""Automated unit and integration test suite for Patient Registration and SATUSEHAT service."""

import asyncio
from datetime import date
from unittest.mock import AsyncMock, patch

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.database import Base, get_db
from app.main import app
from app.models import Dokter, Pasien, Poli
from app.schemas.pasien import PasienCreate
from app.services.satusehat_service import SatuSehatService, satusehat_service


# ---------------------------------------------------------------------------
# TEST 1: Pydantic Validation Tests
# ---------------------------------------------------------------------------

def test_pydantic_validation_invalid_nik():
    """Validates that non-16 digit NIKs are rejected with validation errors."""
    with pytest.raises(ValidationError):
        PasienCreate(
            nik="12345",  # Too short
            nama_pasien="Siti",
            jenis_kelamin="P",
            tanggal_lahir=date(1995, 1, 1),
            alamat_domisili="Kota Serang",
        )

    with pytest.raises(ValidationError):
        PasienCreate(
            nik="320112345678000A",  # Non-digit
            nama_pasien="Siti",
            jenis_kelamin="P",
            tanggal_lahir=date(1995, 1, 1),
            alamat_domisili="Kota Serang",
        )


def test_pydantic_validation_valid():
    """Validates that well-formed payload succeeds."""
    model = PasienCreate(
        nik="3673012345670001",
        nama_pasien="Siti Aminah",
        jenis_kelamin="P",
        tanggal_lahir=date(1995, 5, 20),
        alamat_domisili="Jl. Raya Serang No. 12",
    )
    assert model.nik == "3673012345670001"
    assert model.nama_pasien == "Siti Aminah"


def test_pydantic_validation_optional_null_and_empty_normalization():
    """Validates that None or empty strings for golongan_darah, no_bpjs, and no_telepon are normalized safely."""
    from app.models.pasien import GolonganDarahEnum

    # Payload with None / empty values that previously triggered 'Input should be a valid string'
    payload = {
        "nik": "3673012345670002",
        "no_bpjs": None,
        "nama_pasien": "Dewi Sartika",
        "jenis_kelamin": "P",
        "tanggal_lahir": "1998-08-15",
        "golongan_darah": None,
        "no_telepon": "",
        "alamat_domisili": "Kec. Kasemen, Kota Serang",
    }
    model = PasienCreate.model_validate(payload)
    assert model.golongan_darah == GolonganDarahEnum.TIDAK_TAHU
    assert model.no_bpjs is None
    assert model.no_telepon is None

    # Empty string for no_bpjs and golongan_darah
    payload2 = {
        "nik": "3673012345670003",
        "no_bpjs": "",
        "nama_pasien": "Ahmad",
        "jenis_kelamin": "L",
        "tanggal_lahir": "1990-01-01",
        "golongan_darah": "",
        "no_telepon": None,
        "alamat_domisili": "Kota Serang",
    }
    model2 = PasienCreate.model_validate(payload2)
    assert model2.golongan_darah == GolonganDarahEnum.TIDAK_TAHU
    assert model2.no_bpjs is None
    assert model2.no_telepon is None


# ---------------------------------------------------------------------------
# TEST 2: SATUSEHAT Service Unit Tests
# ---------------------------------------------------------------------------

def test_satusehat_service_token_cache():
    """Validates that OAuth2 token is retrieved and cached properly."""
    async def _run():
        svc = SatuSehatService()
        svc.client_id = "test_client_id"
        svc.client_secret = "test_client_secret"

        mock_resp = httpx.Response(
            status_code=200,
            json={
                "access_token": "mock_token_abc_123",
                "expires_in": "3600",
            },
            request=httpx.Request("POST", "http://test"),
        )

        with patch("httpx.AsyncClient.post", return_value=mock_resp):
            token1 = await svc.get_access_token()
            assert token1 == "mock_token_abc_123"
            assert svc._access_token == "mock_token_abc_123"

            # Second call should use in-memory cache without calling HTTP client
            token2 = await svc.get_access_token()
            assert token2 == "mock_token_abc_123"

    asyncio.run(_run())


def test_satusehat_get_patient_by_nik():
    """Validates parsing FHIR Bundle response to extract IHS Number."""
    async def _run():
        svc = SatuSehatService()
        svc._access_token = "mock_valid_token"
        svc._token_expires_at = 9999999999.0

        mock_resp = httpx.Response(
            status_code=200,
            json={
                "resourceType": "Bundle",
                "entry": [
                    {
                        "resource": {
                            "resourceType": "Patient",
                            "id": "P02280547535",
                            "name": [{"text": "Siti Aminah"}],
                        }
                    }
                ],
            },
            request=httpx.Request("GET", "http://test"),
        )

        with patch("httpx.AsyncClient.get", return_value=mock_resp):
            patient = await svc.get_patient_by_nik("3673012345670001")
            assert patient is not None
            assert patient["id"] == "P02280547535"

    asyncio.run(_run())


def test_satusehat_patient_lookup_fault_tolerant():
    """Validates that network errors gracefully return None rather than raising exceptions."""
    async def _run():
        svc = SatuSehatService()
        svc._access_token = "mock_valid_token"
        svc._token_expires_at = 9999999999.0

        with patch("httpx.AsyncClient.get", side_effect=Exception("Connection timed out")):
            patient = await svc.get_patient_by_nik("3673012345670001")
            assert patient is None

    asyncio.run(_run())


def test_build_encounter_payload():
    """Validates FHIR Encounter payload generator."""
    svc = SatuSehatService()
    svc.org_id = "test_org_123"
    payload = svc.build_rawat_jalan_encounter_payload(
        nomor_registrasi="REG-20260904-0001",
        ihs_patient_id="P02280547535",
        nama_pasien="Siti Aminah",
        ihs_practitioner_id="10002345678",
        nama_dokter="dr. Dian Permata, Sp.OG",
        ihs_location_id="loc_obgyn_01",
        nama_poli="Poli Obgyn",
    )
    assert payload["resourceType"] == "Encounter"
    assert payload["status"] == "arrived"
    assert payload["subject"]["reference"] == "Patient/P02280547535"
    assert payload["participant"][0]["individual"]["reference"] == "Practitioner/10002345678"
    assert payload["location"][0]["location"]["reference"] == "Location/loc_obgyn_01"


# ---------------------------------------------------------------------------
# TEST 3: End-to-End API Integration with SQLite Async
# ---------------------------------------------------------------------------

def test_e2e_registration_and_admission():
    """Tests patient registration, duplicate check, search, and clinic admission with queue generation."""
    async def _run():
        test_db_url = "sqlite+aiosqlite:///:memory:"
        engine = create_async_engine(test_db_url, echo=False)
        session_factory = async_sessionmaker(
            bind=engine,
            expire_on_commit=False,
            class_=AsyncSession,
        )

        # Create tables
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)

        # Seed Master Poli & Dokter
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
            await session.commit()

        # Override get_db dependency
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
            # Mock SATUSEHAT lookup to return an IHS Number
            with patch.object(
                satusehat_service,
                "get_patient_by_nik",
                new_callable=AsyncMock,
                return_value={"id": "P02280547535"},
            ):
                client = TestClient(app)

                # 1. Register Patient
                reg_payload = {
                    "nik": "3673012345670001",
                    "nama_pasien": "Siti Aminah",
                    "jenis_kelamin": "P",
                    "tanggal_lahir": "1995-05-20",
                    "golongan_darah": "O",
                    "no_telepon": "081234567890",
                    "alamat_domisili": "Jl. Raya Serang Km 4",
                }
                res_reg = client.post("/api/v1/pasien/register", json=reg_payload)
                assert res_reg.status_code == 201, res_reg.text
                patient_data = res_reg.json()
                pasien_id = patient_data["id"]
                assert patient_data["nik"] == "3673012345670001"
                assert patient_data["ihs_number"] == "P02280547535"
                assert "-" in patient_data["nomor_rm"]

                # 2. Register Duplicate NIK (should return existing patient)
                res_dup = client.post("/api/v1/pasien/register", json=reg_payload)
                assert res_dup.status_code in [200, 201]
                dup_data = res_dup.json()
                assert dup_data["id"] == pasien_id

                # 3. Search Patient by NIK
                res_search_nik = client.get("/api/v1/pasien/search?nik=3673012345670001")
                assert res_search_nik.status_code == 200
                assert res_search_nik.json()["total"] == 1
                assert res_search_nik.json()["data"][0]["id"] == pasien_id

                # 4. Search Patient by Name
                res_search_name = client.get("/api/v1/pasien/search?nama=Aminah")
                assert res_search_name.status_code == 200
                assert res_search_name.json()["total"] == 1

                # 5. Patient Admission to Obgyn Clinic (First patient -> A-001)
                admisi_payload = {
                    "poli_id": 1,
                    "dokter_id": 1,
                    "penjamin": "BPJS",
                    "nomor_sep": "SEP-2026-0001",
                }
                res_adm = client.post(
                    f"/api/v1/pasien/{pasien_id}/admisi", json=admisi_payload
                )
                assert res_adm.status_code == 201, res_adm.text
                adm_data = res_adm.json()
                assert adm_data["nomor_registrasi"].startswith("REG-")
                assert adm_data["antrean"] is not None
                assert adm_data["antrean"]["kode_awalan"] == "A"
                assert adm_data["antrean"]["nomor_urut"] == 1
                assert adm_data["antrean"]["nomor_lengkap"] == "A-001"

                # 6. Second admission (Second queue ticket -> A-002)
                res_adm2 = client.post(
                    f"/api/v1/pasien/{pasien_id}/admisi", json=admisi_payload
                )
                assert res_adm2.status_code == 201
                assert res_adm2.json()["antrean"]["nomor_lengkap"] == "A-002"

        finally:
            app.dependency_overrides.clear()
            await engine.dispose()

    asyncio.run(_run())

