"""SATUSEHAT Kemenkes RI Integration Service (HL7 FHIR R4 Engine)."""

import logging
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
import httpx
from app.core.config import settings

logger = logging.getLogger(__name__)


class SatuSehatService:
    """
    Client for interacting with Kemenkes SATUSEHAT Platform.
    Manages OAuth2 access tokens and interoperability FHIR R4 operations.
    """

    def __init__(self) -> None:
        self.auth_url = settings.SATUSEHAT_AUTH_URL.rstrip("/")
        self.fhir_url = settings.SATUSEHAT_FHIR_URL.rstrip("/")
        self.client_id = settings.SATUSEHAT_CLIENT_ID
        self.client_secret = settings.SATUSEHAT_CLIENT_SECRET
        self.org_id = settings.SATUSEHAT_ORGANIZATION_ID
        self.timeout = 10.0  # Seconds

        self._access_token: Optional[str] = None
        self._token_expires_at: float = 0.0

    async def get_access_token(self, force_refresh: bool = False) -> str:
        """
        Retrieves OAuth2 access token via Client Credentials grant.
        Uses in-memory cache with 60-second expiration buffer.
        """
        now = time.time()
        if not force_refresh and self._access_token and now < self._token_expires_at:
            return self._access_token

        token_endpoint = f"{self.auth_url}/accesstoken?grant_type=client_credentials"
        headers = {"Content-Type": "application/x-www-form-urlencoded"}
        data = {
            "client_id": self.client_id,
            "client_secret": self.client_secret,
        }

        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                response = await client.post(token_endpoint, headers=headers, data=data)
                response.raise_for_status()
                payload = response.json()

                self._access_token = payload.get("access_token")
                expires_in = int(payload.get("expires_in", 3600))
                # 60 seconds buffer before expiration
                self._token_expires_at = now + expires_in - 60
                return self._access_token or ""
        except Exception as exc:
            logger.error("Failed to obtain SATUSEHAT OAuth2 token: %s", exc)
            raise RuntimeError(f"Gagal otentikasi SATUSEHAT: {exc}") from exc

    async def get_patient_by_nik(self, nik: str) -> Optional[Dict[str, Any]]:
        """
        Queries SATUSEHAT FHIR Patient resource using Indonesian NIK (16 digits).
        Returns patient resource dictionary if found, or None.
        Fault-tolerant: Network/API failures return None without throwing to prevent admission downtime.
        """
        if not nik or len(nik) != 16:
            return None

        try:
            token = await self.get_access_token()
        except Exception as exc:
            logger.warning("SATUSEHAT token unavailable for patient lookup: %s", exc)
            return None

        query_url = f"{self.fhir_url}/Patient"
        params = {"identifier": f"https://fhir.kemkes.go.id/id/nik|{nik}"}
        headers = {
            "Authorization": f"Bearer {token}",
            "Accept": "application/json",
        }

        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                response = await client.get(query_url, params=params, headers=headers)

                if response.status_code == 401:
                    # Token expired prematurely; retry once
                    token = await self.get_access_token(force_refresh=True)
                    headers["Authorization"] = f"Bearer {token}"
                    response = await client.get(query_url, params=params, headers=headers)

                if response.status_code != 200:
                    logger.warning(
                        "SATUSEHAT Patient lookup returned status %d for NIK %s: %s",
                        response.status_code,
                        nik,
                        response.text,
                    )
                    return None

                bundle = response.json()
                entries = bundle.get("entry", [])
                if entries and isinstance(entries, list):
                    first_resource = entries[0].get("resource")
                    if isinstance(first_resource, dict):
                        return first_resource
                return None
        except httpx.TimeoutException:
            logger.warning("SATUSEHAT Patient lookup timed out for NIK %s", nik)
            return None
        except Exception as exc:
            logger.warning("SATUSEHAT Patient lookup failed for NIK %s: %s", nik, exc)
            return None

    def build_rawat_jalan_encounter_payload(
        self,
        nomor_registrasi: str,
        ihs_patient_id: str,
        nama_pasien: str,
        ihs_practitioner_id: str,
        nama_dokter: str,
        ihs_location_id: str,
        nama_poli: str,
        waktu_mulai: Optional[datetime] = None,
    ) -> Dict[str, Any]:
        """
        Builds standardized HL7 FHIR R4 Encounter resource payload for Outpatient (Rawat Jalan).
        Adheres to Kemenkes SATUSEHAT Outpatient Encounter specification.
        """
        if not waktu_mulai:
            waktu_mulai = datetime.now(timezone.utc)
        start_iso = waktu_mulai.strftime("%Y-%m-%dT%H:%M:%S+00:00")

        return {
            "resourceType": "Encounter",
            "identifier": [
                {
                    "system": f"http://sys-ids.kemkes.go.id/encounter/{self.org_id}",
                    "value": nomor_registrasi,
                }
            ],
            "status": "arrived",
            "class": {
                "system": "http://terminology.hl7.org/CodeSystem/v3-ActCode",
                "code": "AMB",
                "display": "ambulatory",
            },
            "subject": {
                "reference": f"Patient/{ihs_patient_id}",
                "display": nama_pasien,
            },
            "participant": [
                {
                    "type": [
                        {
                            "coding": [
                                {
                                    "system": "http://terminology.hl7.org/CodeSystem/v3-ParticipationType",
                                    "code": "ATND",
                                    "display": "attender",
                                }
                            ]
                        }
                    ],
                    "individual": {
                        "reference": f"Practitioner/{ihs_practitioner_id}",
                        "display": nama_dokter,
                    },
                }
            ],
            "period": {
                "start": start_iso,
            },
            "location": [
                {
                    "location": {
                        "reference": f"Location/{ihs_location_id}",
                        "display": nama_poli,
                    },
                    "period": {
                        "start": start_iso,
                    },
                    "extension": [
                        {
                            "url": "https://fhir.kemkes.go.id/r4/StructureDefinition/ServiceClass",
                            "extension": [
                                {
                                    "url": "value",
                                    "valueCodeableConcept": {
                                        "coding": [
                                            {
                                                "system": "http://terminology.kemkes.go.id/CodeSystem/locationServiceClass-Outpatient",
                                                "code": "reguler",
                                                "display": "Kelas Reguler",
                                            }
                                        ]
                                    },
                                },
                                {
                                    "url": "upgradeClassIndicator",
                                    "valueCodeableConcept": {
                                        "coding": [
                                            {
                                                "system": "http://terminology.kemkes.go.id/CodeSystem/locationUpgradeClass",
                                                "code": "kelas-tetap",
                                                "display": "Kelas Tetap Perawatan",
                                            }
                                        ]
                                    },
                                },
                            ],
                        }
                    ],
                }
            ],
            "statusHistory": [
                {
                    "status": "arrived",
                    "period": {
                        "start": start_iso,
                    },
                }
            ],
            "serviceProvider": {
                "reference": f"Organization/{self.org_id}",
            },
        }

    async def create_encounter(self, encounter_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Sends Outpatient Encounter to SATUSEHAT FHIR R4 endpoint.
        """
        token = await self.get_access_token()
        url = f"{self.fhir_url}/Encounter"
        headers = {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        }

        async with httpx.AsyncClient(timeout=self.timeout) as client:
            response = await client.post(url, headers=headers, json=encounter_data)
            response.raise_for_status()
            return response.json()


satusehat_service = SatuSehatService()
