"""Cryptographic Audit Trail service for SIMRS-IBUNDA."""

import hashlib
from datetime import datetime, timezone
from typing import Any, Dict, Optional
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.models.audit_trail import AuditTrail


async def record_audit_trail(
    db: AsyncSession,
    user_id: int,
    ip_address: str,
    aksi: str,
    tabel_terdampak: str,
    record_id: int,
    payload_before: Optional[Dict[str, Any]] = None,
    payload_after: Optional[Dict[str, Any]] = None,
) -> AuditTrail:
    """
    Creates an immutable audit trail entry with SHA-256 cryptographic hash chaining.
    Chain format: SHA-256(f"{record_id}:{aksi}:{timestamp}:{previous_hash}")
    """
    stmt = select(AuditTrail.current_hash).order_by(AuditTrail.id.desc()).limit(1)
    last_hash = (await db.execute(stmt)).scalar_one_or_none()
    previous_hash = last_hash if last_hash else "0" * 64

    now = datetime.now(timezone.utc)
    raw_chain = f"{record_id}:{aksi}:{now.isoformat()}:{previous_hash}"
    current_hash = hashlib.sha256(raw_chain.encode("utf-8")).hexdigest()

    audit = AuditTrail(
        user_id=user_id,
        ip_address=ip_address or "127.0.0.1",
        aksi=aksi,
        tabel_terdampak=tabel_terdampak,
        record_id=record_id,
        payload_before=payload_before,
        payload_after=payload_after,
        previous_hash=previous_hash,
        current_hash=current_hash,
        created_at=now,
    )
    db.add(audit)
    await db.flush()
    return audit
