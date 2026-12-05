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
- [x] Demo/trial experience: `DEMO_MODE=true` serves canned, clearly-marked chat answers and a demo model with no Ollama (router + /v1 API + compose/.env.example)
- [x] Vercel demo deployment: `vercel.json` SPA build, frontend demo mode (VITE_DEMO_MODE, full UI on canned answers, no backend), GitHub Action auto-deploys main once VERCEL_TOKEN/VERCEL_ORG_ID/VERCEL_PROJECT_ID secrets exist
- [x] First-run onboarding: shared EmptyState with guidance on Files, Prompts, Models, Projects (i18n en/ar/fr/de); Chat already had suggested prompts

## In progress

- [x] Fresh-deploy path audit and fixes: `.env.example` completeness, minio registry move
- [x] First-boot model pull: router auto-pulls the default Ollama model in the background on startup (`OLLAMA_AUTO_PULL=false` to disable)
- [x] Dependabot triage: 29 PRs resolved - uuid 14/glob 15 + node:18 images retired, express 5, helmet 8, jose 6, eslint 10, typescript 6, recharts 3, CI actions; 4 mobile majors deferred to a coordinated Expo SDK upgrade

## Next (by impact)

- [ ] End-to-end chat verification on a real deployment (codespace or user machine): register, login, send message, streamed reply, reload persistence
- [ ] First-run onboarding: empty-state guidance per page
- [x] Demo/trial experience: `DEMO_MODE=true` serves canned, clearly-marked chat answers and a demo model with no Ollama (router + /v1 API + compose/.env.example)

## Later

- [ ] Expo SDK upgrade for mobile-app (51 -> current): unblocks reanimated 4, gesture-handler 3, react-navigation 7, expo-av 16 (needs a native build pass)
- [ ] PR #91 (OpenDrSai agent capabilities merge) - needs a dedicated review
- [ ] CI in GitHub Actions once billing is re-enabled (build + lint + smoke per service)
- [ ] Release packaging: versioned images instead of local builds
- [ ] Mobile app (React Native) parity with the web chat
