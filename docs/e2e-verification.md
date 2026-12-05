# E2E verification (Phase B, native run, no Docker)

Date: 2026-12-05. Stack run natively in a sandbox without Docker:
Redis 7.2.6 (built from source), PostgreSQL 16 (pgserver), auth service (:3001), Ollama 0.40 + `smollm2:135m`, router (:3002), gateway (:3000).

| Check | Result |
|---|---|
| Gateway /health with Redis up | healthy, redis connected |
| POST /api/v1/chat without token | 401 UNAUTHORIZED |
| Signed token missing `userId` | 401 INVALID_TOKEN (previously crashed the gateway) |
| POST /api/v1/chat with valid JWT -> proxy -> router -> Ollama | 200, real model reply |
| GET /api/v1/models with valid JWT | 200, lists the installed model |
| Register via gateway -> auth -> Postgres | 200, user + tokens issued |
| Login with issued credentials | 200, tokens issued |
| Chat using the token issued by auth | 200, real model reply |
| Login with wrong password | 401 |
| Duplicate registration | 400 |
| Refresh token | 200 |
| Logout, then reuse the old access token | 401 TOKEN_REVOKED |

Bugs found and fixed by this run:
1. Proxy path rewrite: every proxied route returned `Route POST / not found`
   because the rewrite regex matched a prefix Express had already stripped.
   Rewrites now operate on the stripped path (`'^/'` -> `'/target/'`) and
   identity rewrites were removed.
2. Claimless JWT crashed the gateway process (fixed earlier, b4c8334).

Browser journey (scripts/e2e/ui-journey.js, headless Chrome 390x844 against
the live stack): register form -> redirected to /chat -> model list loads
(smollm2:135m) -> message sent -> real model reply rendered. Passed.

Reproduce: `scripts/e2e/start-native-stack.sh` (needs Redis, Ollama binaries
and `pip install pgserver`; paths at top of the script), serve
`frontend/dist` on :4199 and start the gateway with
`FRONTEND_URL=http://127.0.0.1:4199` for CORS, then run the journey script.

Not yet covered: chat persistence/memory service, files/voice services,
Docker/compose/nginx layer.
