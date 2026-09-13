"""Integrasi SATUSEHAT Kemenkes (HL7 FHIR R4) Endpoints."""

from fastapi import APIRouter
from app.core.config import settings

router = APIRouter(prefix="/satusehat", tags=["SATUSEHAT Kemenkes"])


@router.get("/config-check")
async def satusehat_config_check():
    """Checks whether SATUSEHAT credentials are configured properly."""
    return {
        "environment": settings.SATUSEHAT_ENV,
        "auth_url": settings.SATUSEHAT_AUTH_URL,
        "fhir_url": settings.SATUSEHAT_FHIR_URL,
        "organization_id_configured": bool(settings.SATUSEHAT_ORGANIZATION_ID),
        "client_id_configured": bool(settings.SATUSEHAT_CLIENT_ID),
        "client_secret_configured": bool(settings.SATUSEHAT_CLIENT_SECRET),
    }
