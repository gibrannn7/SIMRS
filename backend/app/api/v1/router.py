"""Aggregated API Version 1 Router."""

from fastapi import APIRouter
from app.api.v1.endpoints import (
    antrean,
    auth,
    dashboard,
    farmasi,
    kasir,
    pasien,
    rekam_medis,
    satusehat,
)

api_v1_router = APIRouter(prefix="/v1")

api_v1_router.include_router(auth.router)
api_v1_router.include_router(dashboard.router)
api_v1_router.include_router(pasien.router)
api_v1_router.include_router(antrean.router)
api_v1_router.include_router(rekam_medis.router)
api_v1_router.include_router(farmasi.router)
api_v1_router.include_router(kasir.router)
api_v1_router.include_router(satusehat.router)
