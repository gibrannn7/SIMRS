"""SIMRS-IBUNDA FastAPI Backend Application Entrypoint."""

from contextlib import asynccontextmanager
from typing import AsyncGenerator
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.v1.router import api_v1_router
from app.core.config import settings
from app.core.database import engine
from app.services.queue_service import queue_manager


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """Application lifespan event handler for startup and shutdown resource management."""
    # Startup actions: connect Redis if available
    await queue_manager.init_redis()
    yield
    # Shutdown actions
    await queue_manager.close()
    await engine.dispose()


app = FastAPI(
    title=settings.APP_NAME,
    description="Core API Service SIMRS RSU Ibunda Serang dengan Integrasi SATUSEHAT Kemenkes RI",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
    lifespan=lifespan,
)

# CORS configuration for frontend and smart TV displays
origins = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:8000",
    "http://127.0.0.1:8000",
    "http://192.168.1.3:3000",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_origin_regex=r"^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+):3000$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health", tags=["Kesehatan Sistem"])
@app.get("/api/v1/health", tags=["Kesehatan Sistem"])
async def health_check():
    """Health check endpoint for container probes and status monitoring."""
    return {
        "status": "healthy",
        "app_name": settings.APP_NAME,
        "environment": settings.APP_ENV,
        "satusehat_env": settings.SATUSEHAT_ENV,
    }


# Include aggregated API v1 router
app.include_router(api_v1_router, prefix="/api")
