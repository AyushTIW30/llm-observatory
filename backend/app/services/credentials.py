from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.credentials import decrypt_provider_key, encrypt_provider_key
from app.models import ProviderCredential

PROVIDERS = {"openai", "gemini", "anthropic", "groq", "openrouter"}

def mask_key(key: str) -> str:
    return f"{key[:4]}{'*' * max(4, len(key)-8)}{key[-4:]}"

async def get_credentials(session: AsyncSession, user_id: int) -> dict[str, str]:
    rows = await session.scalars(select(ProviderCredential).where(
        ProviderCredential.user_id == user_id, ProviderCredential.status == "active"))
    return {row.provider: decrypt_provider_key(row.encrypted_key, row.nonce) for row in rows}
