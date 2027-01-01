import uuid
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_user
from app.core.config import get_settings
from app.core.credentials import decrypt_provider_key, encrypt_provider_key
from app.core.db import get_session
from app.core.security import generate_api_key
from app.models import ApiKey, ProviderCredential, User
from app.schemas.auth import (
    ApiKeyCreate,
    ApiKeyCreatedOut,
    ApiKeyOut,
    FallbackSettingsOut,
    FallbackSettingsUpdate,
    ProviderCredentialCreate,
    ProviderCredentialOut,
)
from app.services.credentials import PROVIDERS, mask_key, try_decrypt
from app.services.provider_check import check_key
from app.services.settings import get_fallback_order, save_fallback_order

router = APIRouter(prefix="/settings", tags=["settings"])
Session = Annotated[AsyncSession, Depends(get_session)]
CurrentUser = Annotated[User, Depends(require_user)]


@router.get("/providers", response_model=list[ProviderCredentialOut])
async def list_providers(session: Session, user: CurrentUser):
    rows = await session.scalars(
        select(ProviderCredential).where(ProviderCredential.user_id == user.id)
    )
    items = []
    for row in rows:
        key = try_decrypt(row)
        items.append(
            ProviderCredentialOut(
                id=row.id,
                provider=row.provider,
                masked_key=mask_key(key) if key else "********",
                status=row.status if key else "unreadable",
                created_at=row.created_at,
                updated_at=row.updated_at,
            )
        )
    return items


@router.put("/providers/{provider}", response_model=ProviderCredentialOut)
async def connect_provider(
    provider: str, body: ProviderCredentialCreate, session: Session, user: CurrentUser
):
    provider = provider.lower()
    if provider not in PROVIDERS or body.provider.lower() != provider:
        raise HTTPException(422, "Unsupported provider")
    row = await session.scalar(
        select(ProviderCredential).where(
            ProviderCredential.user_id == user.id, ProviderCredential.provider == provider
        )
    )
    encrypted, nonce = encrypt_provider_key(body.api_key)
    if row is None:
        row = ProviderCredential(
            user_id=user.id, provider=provider, encrypted_key=encrypted, nonce=nonce
        )
        session.add(row)
    else:
        row.encrypted_key, row.nonce, row.status = encrypted, nonce, "active"
    await session.commit()
    await session.refresh(row)
    return ProviderCredentialOut(
        id=row.id,
        provider=row.provider,
        masked_key=mask_key(body.api_key),
        status=row.status,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


@router.delete("/providers/{provider}", status_code=204)
async def delete_provider(provider: str, session: Session, user: CurrentUser):
    row = await session.scalar(
        select(ProviderCredential).where(
            ProviderCredential.user_id == user.id, ProviderCredential.provider == provider.lower()
        )
    )
    if row is None:
        raise HTTPException(404, "Provider credential not found")
    await session.delete(row)
    await session.commit()


@router.post("/providers/{provider}/test")
async def test_provider(provider: str, session: Session, user: CurrentUser):
    provider = provider.lower()
    # No status filter: a key marked invalid can be tested again.
    row = await session.scalar(
        select(ProviderCredential).where(
            ProviderCredential.user_id == user.id, ProviderCredential.provider == provider
        )
    )
    if row is None:
        raise HTTPException(404, "Provider credential not found")
    try:
        api_key = decrypt_provider_key(row.encrypted_key, row.nonce)
    except Exception:
        connected, message = False, "The saved key cannot be read. Add it again."
    else:
        connected, message = await check_key(provider, api_key)
    # None means we could not tell, so the saved status stays as it was.
    if connected is not None:
        row.status = "active" if connected else "invalid"
        await session.commit()
    return {"provider": provider, "connected": connected, "message": message}


@router.get("/api-keys", response_model=list[ApiKeyOut])
async def list_api_keys(session: Session, user: CurrentUser):
    result = await session.scalars(
        select(ApiKey).where(ApiKey.user_id == user.id).order_by(ApiKey.created_at.desc())
    )
    return list(result)


@router.post("/api-keys", response_model=ApiKeyCreatedOut, status_code=status.HTTP_201_CREATED)
async def create_api_key(body: ApiKeyCreate, session: Session, user: CurrentUser):
    raw_key, prefix, key_hash = generate_api_key()
    api_key = ApiKey(
        id=uuid.uuid4(),
        user_id=user.id,
        name=body.name.strip(),
        key_prefix=prefix,
        key_hash=key_hash,
    )
    session.add(api_key)
    await session.commit()
    await session.refresh(api_key)
    return ApiKeyCreatedOut(
        id=api_key.id,
        name=api_key.name,
        key_prefix=api_key.key_prefix,
        created_at=api_key.created_at,
        last_used_at=api_key.last_used_at,
        revoked_at=api_key.revoked_at,
        key=raw_key,
    )


@router.delete("/api-keys/{key_id}", response_model=ApiKeyOut)
async def revoke_api_key(key_id: uuid.UUID, session: Session, user: CurrentUser):
    api_key = await session.scalar(
        select(ApiKey).where(ApiKey.id == key_id, ApiKey.user_id == user.id)
    )
    if api_key is None:
        raise HTTPException(status_code=404, detail="API key not found")
    if api_key.revoked_at is None:
        api_key.revoked_at = datetime.now(UTC)
        await session.commit()
        await session.refresh(api_key)
    return api_key


@router.get("/fallback", response_model=FallbackSettingsOut)
async def read_fallback(session: Session, user: CurrentUser) -> FallbackSettingsOut:
    settings = get_settings()
    order, updated_at = await get_fallback_order(session, settings, user.id)
    return FallbackSettingsOut(
        fallback_order=order,
        available_models=settings.model_list,
        judge_model=settings.judge_model,
        mock_llm=settings.mock_llm,
        updated_at=updated_at,
        providers=settings.provider_status(),
    )


@router.put("/fallback", response_model=FallbackSettingsOut)
async def update_fallback(
    body: FallbackSettingsUpdate, session: Session, user: CurrentUser
) -> FallbackSettingsOut:
    settings = get_settings()
    if not settings.model_list:
        raise HTTPException(503, "No models configured. Set MODELS in .env.")
    if len(set(body.fallback_order)) != len(body.fallback_order):
        raise HTTPException(422, "Each model can only be listed once")
    if unknown := [m for m in body.fallback_order if m not in settings.model_list]:
        raise HTTPException(422, f"Unknown model: {', '.join(unknown)}")
    updated_at = await save_fallback_order(session, body.fallback_order, user.id)
    return FallbackSettingsOut(
        fallback_order=body.fallback_order,
        available_models=settings.model_list,
        judge_model=settings.judge_model,
        mock_llm=settings.mock_llm,
        updated_at=updated_at,
        providers=settings.provider_status(),
    )
