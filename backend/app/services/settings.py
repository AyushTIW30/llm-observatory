from datetime import UTC, datetime

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.models import AppSetting

FALLBACK_ORDER_KEY = "fallback_order"


async def get_fallback_order(
    session: AsyncSession, settings: Settings, user_id: int | None = None
) -> tuple[list[str], datetime | None]:
    row = (
        await session.get(AppSetting, {"key": FALLBACK_ORDER_KEY, "user_id": user_id})
        if user_id is not None
        else None
    )
    allowed = set(settings.model_list)
    if row and isinstance(row.value, list):
        cleaned = list(
            dict.fromkeys(
                m for m in row.value if isinstance(m, str) and m in allowed
            )
        )
        if cleaned:
            return cleaned, row.updated_at
    default_order = settings.fallback_list or settings.model_list
    return list(default_order), None


async def save_fallback_order(session: AsyncSession, order: list[str], user_id: int) -> datetime:
    now = datetime.now(UTC)
    row = await session.get(AppSetting, {"key": FALLBACK_ORDER_KEY, "user_id": user_id})
    if row is None:
        row = AppSetting(key=FALLBACK_ORDER_KEY, user_id=user_id, value=order, updated_at=now)
        session.add(row)
    else:
        row.value = order
        row.updated_at = now
    await session.commit()
    await session.refresh(row)
    return row.updated_at
