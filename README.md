# LLM Observatory

Monitor, evaluate and compare LLMs.

**Status: step 2 of 3.** The chat, compare, tracing and judge APIs work. The screens still show sample data, and there is no sign-in yet, so the ports only listen on your own machine.

## Run with Docker

```sh
cp .env.example .env && docker compose up --build
```

- App: http://localhost:5173
- API docs: http://localhost:8000/docs

## API examples

```sh
curl -s localhost:8000/chat -H 'content-type: application/json' \
  -d '{"messages":[{"role":"user","content":"Hello"}],"evaluate":true}'

curl -s localhost:8000/compare -H 'content-type: application/json' \
  -d '{"messages":[{"role":"user","content":"Hello"}],"models":["openai/gpt-6.1-terra","anthropic/claude-haiku-5-5"]}'

curl -s localhost:8000/traces/TRACE_ID                    # attempts and scores
curl -s -X POST localhost:8000/traces/TRACE_ID/evaluate   # run the judge again
```

## Real models

In `.env`, set `MOCK_LLM=false`, add the provider keys, and set `MODELS`, `FALLBACK_MODELS` and `JUDGE_MODEL` to models your keys can use. Then restart with `docker compose up -d`.

## Checks

```sh
cd frontend && npm ci && npm run typecheck && npm run lint && npm test && npm run build
cd backend && pip install -r requirements-dev.txt && ruff check . && pytest
```
