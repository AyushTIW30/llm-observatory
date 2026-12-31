import base64
import os

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.core.config import get_settings


def _key() -> bytes:
    raw = get_settings().credential_encryption_key
    if not raw:
        raise RuntimeError("CREDENTIAL_ENCRYPTION_KEY must be configured")
    key = base64.urlsafe_b64decode(raw + "=" * (-len(raw) % 4))
    if len(key) != 32:
        raise RuntimeError("CREDENTIAL_ENCRYPTION_KEY must be a 32-byte base64 key")
    return key

def encrypt_provider_key(value: str) -> tuple[str, str]:
    nonce = os.urandom(12)
    encrypted = AESGCM(_key()).encrypt(nonce, value.encode(), None)
    return base64.b64encode(encrypted).decode(), base64.b64encode(nonce).decode()

def decrypt_provider_key(encrypted: str, nonce: str) -> str:
    return AESGCM(_key()).decrypt(
        base64.b64decode(nonce), base64.b64decode(encrypted), None
    ).decode()
