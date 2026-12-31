# LLM Observatory

Monitor, evaluate and compare LLMs.

**Status: step 1 of 3.** The project base is in place. The screens still show sample data, and there is no chat, tracing or sign-in yet.

## Run with Docker

```sh
cp .env.example .env && docker compose up --build
```

- App: http://localhost:5173
- API docs: http://localhost:8000/docs

## Checks

```sh
cd frontend && npm ci && npm run typecheck && npm run lint && npm test && npm run build
cd backend && pip install -r requirements-dev.txt && ruff check . && pytest
```
