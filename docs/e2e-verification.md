# E2E verification (Phase B, native run, no Docker)

Date: 2026-12-05. Stack run natively in a sandbox without Docker:
Redis 7.2.6 (built from source), Ollama 0.40 + `smollm2:135m`, router (:3002), gateway (:3000).

| Check | Result |
|---|---|
| Gateway /health with Redis up | healthy, redis connected |
| POST /api/v1/chat without token | 401 UNAUTHORIZED |
| Signed token missing `userId` | 401 INVALID_TOKEN (previously crashed the gateway) |
| POST /api/v1/chat with valid JWT -> proxy -> router -> Ollama | 200, real model reply |
| GET /api/v1/models with valid JWT | 200, lists the installed model |

Bugs found and fixed by this run:
1. Proxy path rewrite: every proxied route returned `Route POST / not found`
   because the rewrite regex matched a prefix Express had already stripped.
   Rewrites now operate on the stripped path (`'^/'` -> `'/target/'`) and
   identity rewrites were removed.
2. Claimless JWT crashed the gateway process (fixed earlier, b4c8334).

Not yet covered: auth service register/login against Postgres, frontend
against the live gateway, remaining 38 services. Next steps for Phase B.
