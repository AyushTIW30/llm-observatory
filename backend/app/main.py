from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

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


@app.exception_handler(RequestValidationError)
async def validation_error(_request: Request, error: RequestValidationError) -> JSONResponse:
    # FastAPI's default reply repeats what was sent, which can be an API key or password.
    detail = [{k: e[k] for k in ("type", "loc", "msg")} for e in error.errors()]
    return JSONResponse(status_code=422, content={"detail": detail})


app.include_router(health.router)
app.include_router(auth.router)
app.include_router(llm.router)
app.include_router(traces.router)
app.include_router(metrics.router)
app.include_router(settings.router)
