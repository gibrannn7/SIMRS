"""Cryptographic security utilities: Password hashing, JWT token handling, and AES-256-GCM Column-Level Encryption (CLE)."""

import hashlib
import os
from datetime import datetime, timedelta, timezone
from typing import Any, Optional, Union
import bcrypt
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
import jwt
from app.core.config import settings


# ---------------------------------------------------------------------------
# 1. Password Hashing & Verification
# ---------------------------------------------------------------------------

def get_password_hash(password: str) -> str:
    """Hashes a plain text password using bcrypt with auto-generated salt."""
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verifies a plain text password against a bcrypt hash."""
    return bcrypt.checkpw(
        plain_password.encode("utf-8"),
        hashed_password.encode("utf-8"),
    )


# ---------------------------------------------------------------------------
# 2. JWT Authentication Tokens
# ---------------------------------------------------------------------------

def create_access_token(
    subject: Union[str, Any],
    roles: list[str],
    expires_delta: Optional[timedelta] = None,
) -> str:
    """Creates a signed JSON Web Token (JWT) with user identifier and roles claim."""
    now = datetime.now(timezone.utc)
    if expires_delta:
        expire = now + expires_delta
    else:
        expire = now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)

    to_encode = {
        "sub": str(subject),
        "roles": roles,
        "exp": expire,
        "iat": now,
    }
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def decode_access_token(token: str) -> dict[str, Any]:
    """Decodes and validates a JWT token signature and expiration."""
    return jwt.decode(
        token,
        settings.SECRET_KEY,
        algorithms=[settings.ALGORITHM],
    )


# ---------------------------------------------------------------------------
# 3. Column-Level Encryption (CLE) - AES-256-GCM
# ---------------------------------------------------------------------------

def _get_aes_key() -> bytes:
    """Extracts raw 32 bytes from configuration for AES-256 key."""
    raw = settings.DATA_ENCRYPTION_KEY.encode("utf-8")
    if len(raw) == 32:
        return raw
    if len(settings.DATA_ENCRYPTION_KEY) == 64:
        try:
            return bytes.fromhex(settings.DATA_ENCRYPTION_KEY)
        except ValueError:
            pass
    return hashlib.sha256(raw).digest()


def encrypt_cle(plain_text: str) -> bytes:
    """
    Encrypts sensitive string data using AES-256-GCM.
    Returns binary format: 12-byte nonce concatenated with ciphertext and 16-byte GCM auth tag.
    """
    if not plain_text:
        return b""
    key = _get_aes_key()
    aesgcm = AESGCM(key)
    nonce = os.urandom(12)
    ciphertext_with_tag = aesgcm.encrypt(nonce, plain_text.encode("utf-8"), None)
    return nonce + ciphertext_with_tag


def decrypt_cle(encrypted_bytes: bytes) -> str:
    """
    Decrypts AES-256-GCM encrypted binary data.
    Verifies authenticity tag before returning plain text.
    """
    if not encrypted_bytes or len(encrypted_bytes) < 12:
        return ""
    key = _get_aes_key()
    aesgcm = AESGCM(key)
    nonce = encrypted_bytes[:12]
    ciphertext_with_tag = encrypted_bytes[12:]
    decrypted = aesgcm.decrypt(nonce, ciphertext_with_tag, None)
    return decrypted.decode("utf-8")


# ---------------------------------------------------------------------------
# 4. Deterministic Blind Indexing / Search Token Hash
# ---------------------------------------------------------------------------

def hash_search_token(plain_text: str) -> str:
    """
    Generates SHA-256 hex digest for exact match indexing without revealing plaintext.
    Used for nik_hash and no_bpjs_hash database indexes.
    """
    if not plain_text:
        return ""
    normalized = plain_text.strip()
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()
