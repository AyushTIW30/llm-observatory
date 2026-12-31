# LLM Observatory

Monitor, evaluate, and compare LLMs behind a single gateway with tracing, retries, fallback routing, cost tracking, and LLM-as-a-Judge scoring.

## Architecture

```mermaid
flowchart LR
  Browser["React + Vite UI<br/>(TanStack Query)"] -->|/api| Nginx["Nginx / Vite Proxy"]
  Client["API Client<br/>(X-API-Key / JWT)"] --> API["FastAPI Backend"]
  Nginx --> API
  API --> PG[("PostgreSQL<br/>users, api_keys, traces,<br/>attempts, evaluations, settings")]
  API --> Redis[("Redis<br/>rate limits & Celery broker")]
  API -->|enqueue| Worker["Celery Worker<br/>save_trace, evaluate_trace"]
  Worker --> PG
  Worker --> Redis
  API -->|mock or LiteLLM| Providers["LLM Providers<br/>OpenAI / Anthropic / Gemini / Groq / OpenRouter"]
  Worker -->|judge| Providers
```

## Quick Start (Docker)

```sh
cp .env.example .env && docker compose up --build
```

Startup runs:
1. Alembic database migrations (`alembic upgrade head`)
2. Idempotent demo trace seeding when `SEED_DEMO_TRACES=true` (`python -m app.seed`)
3. FastAPI server, which creates the demo user from `DEMO_USER_EMAIL` / `DEMO_USER_PASSWORD` if absent
4. Celery worker for asynchronous trace persistence and judge evaluation
5. Nginx-served React frontend proxying `/api` to the backend

- **App:** http://localhost:5173
- **API docs:** http://localhost:8000/docs
- **Default local demo login:** see `DEMO_USER_EMAIL` and `DEMO_USER_PASSWORD` in `.env.example` (change these and `JWT_SECRET` before deploying anywhere)

To reset everything to a clean state:

```sh
docker compose down -v && docker compose up --build
```

To re-seed demo traces manually (all seeded traces are marked `is_demo=true` and labelled **DEMO** in the UI):

```sh
docker compose exec backend python -m app.seed --reset
```

## Auth & API Examples

### 1. Log in to get a JWT

```sh
TOKEN=$(curl -s -X POST http://localhost:8000/auth/login \
  -H 'content-type: application/json' \
  -d '{"email":"demo@observatory.local","password":"observatory-demo"}' \
  | python -c "import sys,json; print(json.load(sys.stdin)['access_token'])")
```

### 2. Create an API key (for `/chat` and `/compare`)

```sh
curl -s -X POST http://localhost:8000/settings/api-keys \
  -H "Authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' \
  -d '{"name":"my-service"}'
```

Keys are stored as SHA-256 hashes; the raw `obs_...` value is returned only once on creation. API keys can call `/chat` and `/compare` only—dashboard, trace, metrics, model, and settings endpoints require a user JWT.

### 3. Call `/chat` with an API key (uses the saved fallback order)

```sh
curl -s -X POST http://localhost:8000/chat \
  -H "X-API-Key: obs_YOUR_KEY" \
  -H 'content-type: application/json' \
  -d '{"messages":[{"role":"user","content":"What is a circuit breaker?"}],"evaluate":true}'
```

### 4. Compare models side by side

```sh
curl -s -X POST http://localhost:8000/compare \
  -H "Authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' \
  -d '{"messages":[{"role":"user","content":"Hello"}],"models":["openai/gpt-6.1-terra","anthropic/claude-haiku-5-5"],"evaluate":true}'
```

### 5. List traces, fetch metrics, and manage fallback order

```sh
# Filter & paginate traces
curl -s "http://localhost:8000/traces?status=failed&page=1&page_size=10" \
  -H "Authorization: Bearer $TOKEN"

# Inspect a trace (attempts + judge evaluations)
curl -s http://localhost:8000/traces/TRACE_ID \
  -H "Authorization: Bearer $TOKEN"

# Trigger LLM-as-a-Judge again
curl -s -X POST http://localhost:8000/traces/TRACE_ID/evaluate \
  -H "Authorization: Bearer $TOKEN"

# Metrics (cost, p50/p95 latency, success rate, daily & per-model breakdown)
curl -s "http://localhost:8000/metrics?days=14&include_demo=true" \
  -H "Authorization: Bearer $TOKEN"

# Read & update fallback order (used by /chat)
curl -s http://localhost:8000/settings/fallback \
  -H "Authorization: Bearer $TOKEN"

curl -s -X PUT http://localhost:8000/settings/fallback \
  -H "Authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' \
  -d '{"fallback_order":["anthropic/claude-haiku-5-5","openai/gpt-6.1-terra"]}'
```

## Using Real Provider Keys

By default, `MOCK_LLM=true` so no provider key is required. To call live models:

1. Edit `.env` (never commit `.env` or real keys):
   ```sh
   MOCK_LLM=false
   OPENAI_API_KEY=sk-...
   ANTHROPIC_API_KEY=sk-ant-...
   GEMINI_API_KEY=...
   GROQ_API_KEY=...
   OPENROUTER_API_KEY=...
   ```
2. Set `MODELS`, `FALLBACK_MODELS`, and `JUDGE_MODEL` to LiteLLM model names (`provider/model`) that your keys can access.
3. Restart the backend and worker:
   ```sh
   docker compose up -d --build backend worker
   ```
4. Confirm provider status (`Configured` / `Not set`) in **Settings**. Raw provider keys are never sent to the browser.

## Checks & CI

GitHub Actions (`.github/workflows/ci.yml`) runs backend lint/tests and frontend typecheck/lint/tests/build on every push to `main` and pull request.

```sh
cd backend && pip install -r requirements-dev.txt && ruff check . && pytest
cd frontend && npm ci && npm run typecheck && npm run lint && npm test && npm run build
```

## Security Notes

- Keep dependency versions pinned (`backend/requirements.txt`, `frontend/package-lock.json`). `litellm` is pinned to `1.113.7` (only the Python library is used, not the proxy).
- Change `JWT_SECRET`, `POSTGRES_PASSWORD`, and `DEMO_USER_PASSWORD` before exposing the service beyond localhost.
- Docker Compose binds ports `5173` and `8000` to `127.0.0.1`.
