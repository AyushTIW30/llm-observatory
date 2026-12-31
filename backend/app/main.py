from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.api import auth, health, llm, metrics, settings, traces
from app.core.config import get_settings
from app.core.db import SessionLocal
from app.services.auth import ensure_demo_user


@asynccontextmanager
async def lifespan(_app: FastAPI):
    async with SessionLocal() as session:
        await ensure_demo_user(session, get_settings())
    yield


app = FastAPI(title="LLM Observatory API", version="0.1.0", lifespan=lifespan)
app.include_router(health.router)
app.include_router(auth.router)
app.include_router(llm.router)
app.include_router(traces.router)
app.include_router(metrics.router)
app.include_router(settings.router)
