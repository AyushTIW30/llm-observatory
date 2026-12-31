# Decisions

- The frontend is a plain React + Vite single-page app with React Router. The earlier server-rendered setup did not match the required stack.
- The existing screen design and sample data are kept until the backend APIs replace them.
- The browser reaches the API under `/api` (nginx in Docker, the Vite proxy in development).
- Migrations run when the backend container starts.
- `/health` says the process is up; `/health/ready` also checks PostgreSQL and Redis.
- Python dependencies are pinned in `requirements.txt`; frontend versions are locked in `package-lock.json`.
- `frontend/.npmrc` sets `legacy-peer-deps` because npm 10 crashed while resolving the peer dependencies.
- LiteLLM is pinned to 1.113.7, which includes the December 2026 proxy security fixes. Only the Python library is used, not the proxy.
- Timeouts, rate limits, connection and server errors are retried with backoff; other errors go straight to the next model.
- `/chat` with a `model` tries it first, then the fallback order. `/compare` never falls back.
- Costs come from LiteLLM's bundled price list; an unknown model has an empty cost. Mock mode shows what the estimated tokens would cost.
- Traces are saved by a Celery task, or directly by the API when the queue is unreachable.
- Judge scores are whole numbers from 1 to 5. An invalid reply is retried once, then marked failed.
