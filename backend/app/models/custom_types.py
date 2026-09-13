"""Custom SQLAlchemy column types for cryptographic Column-Level Encryption (CLE)."""

from typing import Any, Optional
from sqlalchemy import VARBINARY, TypeDecorator
from app.core.security import decrypt_cle, encrypt_cle


class EncryptedString(TypeDecorator):
    """
    Transparent AES-256-GCM Column-Level Encryption (CLE) TypeDecorator.
    Stores data as VARBINARY(256) in MySQL and presents it as a plain string in Python.
    """

    impl = VARBINARY(256)
    cache_ok = True

    def process_bind_param(self, value: Optional[str], dialect: Any) -> Optional[bytes]:
        """Encrypts plain string into ciphertext bytes with 12-byte nonce before writing to DB."""
        if value is None:
            return None
        if isinstance(value, bytes):
            return value
        return encrypt_cle(str(value))

    def process_result_value(self, value: Optional[bytes], dialect: Any) -> Optional[str]:
        """Decrypts ciphertext bytes from DB into plain string before returning to application."""
        if value is None:
            return None
        if isinstance(value, str):
            return value
        return decrypt_cle(value)
