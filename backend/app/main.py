from fastapi import FastAPI

from app.api import health, llm, traces

app = FastAPI(title="LLM Observatory API", version="0.1.0")
app.include_router(health.router)
app.include_router(llm.router)
app.include_router(traces.router)
