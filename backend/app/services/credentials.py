import logging

from cryptography.exceptions import InvalidTag
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.credentials import decrypt_provider_key
from app.models import ProviderCredential

logger = logging.getLogger(__name__)

PROVIDERS = {"openai", "gemini", "anthropic", "groq", "openrouter"}


def mask_key(key: str) -> str:
    # Real provider keys are long. Reveal nothing of a short one.
    if len(key) < 16:
        return "********"
    return f"{key[:4]}********{key[-4:]}"


def try_decrypt(row: ProviderCredential) -> str | None:
    """None when the stored key cannot be read, e.g. the encryption key has changed."""
    try:
        return decrypt_provider_key(row.encrypted_key, row.nonce)
    except (InvalidTag, ValueError):
        logger.warning("Unreadable %s credential for user %s", row.provider, row.user_id)
        return None


async def get_credentials(session: AsyncSession, user_id: int) -> dict[str, str]:
    rows = await session.scalars(
        select(ProviderCredential).where(
            ProviderCredential.user_id == user_id, ProviderCredential.status == "active"
        )
    )
    keys = {row.provider: try_decrypt(row) for row in rows}
    return {provider: key for provider, key in keys.items() if key is not None}
