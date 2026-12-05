# DRS AI Roadmap

What "user-ready" means for this project and how work is ordered. Updated as items ship.

## Definition of user-ready

A new user can:

1. **Deploy** the stack with `docker compose up` and a copied `.env.example`, on one machine, without manual fixes.
2. **Register and log in** from a phone or desktop browser, including first-run server connection.
3. **Chat** with a local model end to end (send, stream, regenerate, history persists across restarts).
4. **Recover** from common failures (model missing, service down, expired session) with a clear message instead of a broken page.

## Shipped

- [x] Mobile-responsive web app: drawer navigation, phone-width chat, safe-area and iOS zoom fixes (verified at 390x844)
- [x] Fresh-deploy compose env wiring and chat page restore
- [x] Registration screen and runtime server address (ServerGate)
- [x] Internal service ports bound to localhost; high/critical security findings closed
- [x] MinIO image moved to quay.io (Docker Hub repo retired; fresh pulls failed)
- [x] Frontend lint at 0 errors (eslint config documents intentional overrides for shadcn/ui and contexts)
- [x] Backend envelope fixes on all pages (`response.data?.data ?? response.data`); Analytics, AdminDashboard, Files, Voice STT no longer render empty
- [x] Models page: model management UI with pull progress, wired to router auto-pull
- [x] npm audit cleared on frontend (react-router-dom v7, uuid override)

## In progress

- [x] Fresh-deploy path audit and fixes: `.env.example` completeness, minio registry move
- [x] First-boot model pull: router auto-pulls the default Ollama model in the background on startup (`OLLAMA_AUTO_PULL=false` to disable)
- [ ] Dependabot triage: 29 open PRs (uuid/glob security groups, express 5, helmet 8, jose 6, eslint 10, mobile majors); verify each locally before merge

## Next (by impact)

- [ ] End-to-end chat verification on a real deployment (codespace or user machine): register, login, send message, streamed reply, reload persistence
- [ ] First-run onboarding: empty-state guidance per page
- [ ] Demo/trial experience: optional read-only demo mode so visitors can try the UI without a local model

## Later

- [ ] CI in GitHub Actions once billing is re-enabled (build + lint + smoke per service)
- [ ] Release packaging: versioned images instead of local builds
- [ ] Mobile app (React Native) parity with the web chat
