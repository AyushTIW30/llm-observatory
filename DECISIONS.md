# Decisions

- The frontend is a plain React + Vite single-page app with React Router. The earlier server-rendered setup did not match the required stack.
- The existing screen design and sample data are kept until the backend APIs replace them.
- The browser reaches the API under `/api` (nginx in Docker, the Vite proxy in development).
- Migrations run when the backend container starts.
- `/health` says the process is up; `/health/ready` also checks PostgreSQL and Redis.
- Python dependencies are pinned in `requirements.txt`; frontend versions are locked in `package-lock.json`.
- `frontend/.npmrc` sets `legacy-peer-deps` because npm 10 crashed while resolving the peer dependencies.
