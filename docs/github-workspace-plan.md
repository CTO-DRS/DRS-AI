# GitHub sign-in + browser workspace (design)

Goal: "Saqr in the browser". Users sign in with GitHub, browse their repos,
let the AI read and edit code, and push the result, all from the web app.
Purely additive: no existing feature or route changes behaviour.

## Decisions

- **OAuth App** (not GitHub App) for v1: scopes `read:user user:email repo`.
  Simplest to register and enough for private repos. Upgrade path to a
  GitHub App (per-repo grants) is noted for Phase C hardening.
- **Secrets**: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`,
  `GITHUB_TOKEN_ENC_KEY` (32-byte base64) come from env only. Never committed.
  `.env.example` documents names with empty values.
- **Token storage**: user GitHub token encrypted with AES-256-GCM in a new
  `github_accounts` table. Never returned to any client, never logged.
- **Login flow**: `GET /auth/github/login` -> GitHub -> `GET /auth/github/callback`
  (state in Redis, single use, 10 min) -> redirect to the frontend with a
  one-time code -> `POST /auth/github/exchange` returns DRS tokens. Tokens
  never travel in a URL.
- **Account linking**: link to an existing account only when GitHub reports the
  email as verified and primary. Otherwise create a new user. No silent takeover.
- **Workspace service** (`github-workspace/`, new, behind the gateway at
  `/api/v1/github`): thin wrapper over the GitHub REST API (no local clones):
  repos, branches, tree, file read, create branch, multi-file commit via the
  Git Data API, open PR. Works per user with their decrypted token.
- **Safe by default**: AI edits are shown as diffs and need a click to commit.
  Commits go to a working branch (`drs-ai/<slug>`) and open a PR. Pushing to a
  default branch needs an explicit confirmation in the UI.

## Cloud model providers (free, non-local)

Findings from the survey of `router/src/services/providerService.ts`:
a provider registry already exists (OpenAI-compatible and Anthropic wire
APIs, presets for openai, anthropic, deepseek, openrouter, gemini, groq,
custom) but it is not usable by real users yet:

- the registry is **global**, not per user, so one user's key serves everyone;
- API keys are stored **in plaintext** in Redis;
- the gateway has **no route** for it and the frontend has **no settings UI**;
- there is no Cerebras preset and the model list does not merge cloud + local.

Plan (extends, does not replace, the existing layer):

- **Per-user BYOK**: each user adds their own key per provider. Keys are
  encrypted at rest (same AES-256-GCM helper as the GitHub token), scoped by
  `X-User-ID`, never returned to clients (only a masked tail), never logged,
  never in the repo.
- **Free-tier presets** (first-class, with a "get a free key" link and the
  known free models): OpenRouter (`:free` models), Google AI Studio / Gemini,
  Groq, Cerebras, Mistral (free experiment tier). Existing presets stay.
- **Unified model picker**: `/models` returns local Ollama models plus each
  enabled provider's models, tagged `local` / `cloud:<provider>` with a
  free badge where known. Provider failures never break the local list.
- **Settings page**: add key, test, enable/disable, remove, per provider.
  i18n in en/ar/fr/de. Fresh installs without Ollama can chat with a free key.
- **Gateway**: authenticated `/api/v1/providers` route.
- **Verification rule**: a provider is marked "verified" only after a real
  free-tier chat call succeeds with a real key; unverified providers are
  labelled as such in the docs.

## Free model out of the box (auto-provisioned), then BYOK

Owner decision (Dec 5): a new user must not need their own key. Each new user
gets one working free model automatically; anything beyond is self-serve.

User flow, in order:
1. Sign in (GitHub or email). A free cloud model is ready immediately.
2. Settings -> "Link your provider": optional BYOK for more providers (the
   encrypted per-user registry above). Local Ollama stays available.

How the auto key works (verified against OpenRouter docs, 2026-12-05):
- One **master OpenRouter account** (the owner's). A Management API key
  (server env only, with an expiry, never in the repo) calls
  `POST /api/v1/keys` to create one sub-key per user. Sub-keys can carry a
  credit limit, an expiry, and can be disabled or deleted per user.
- The sub-key is stored encrypted server side and used by the router on the
  user's behalf. It is never sent to the browser.
- **Hard limits** so nobody drains the master: sub-key credit limit set to a
  token amount (paid models blocked), router allow-list restricted to `:free`
  models, and a per-user daily request quota enforced by DRS itself.

What the docs say about capacity, and what that means:
- Free-model limits are per **account**, not per key: 20 requests/min and
  50 requests/day while the master has bought under $10 of credits, 1000/day
  at $10 or more. All users' auto keys share that one pool.
- So auto keys give isolation, revocation and accounting, not extra quota.
  DRS therefore meters per user (default 10 free requests/day, configurable)
  and guards the shared pool by reading `GET /api/v1/key`
  (`free_model_daily_requests`). When the pool is empty users see a clear
  "free pool used up, try again tomorrow or link your own provider" message.
- Owner choice, not assumed: buying $10 of credits on the master lifts the
  pool to 1000/day. The platform works without it.
- Groq and Cerebras limits are per organisation and no programmatic key
  creation was verified, so they are offered as BYOK presets. If wanted
  later, one server-held shared key can serve as a second free option under
  the same per-user metering.
- GitHub Models is **not an option**: GitHub's docs state it was fully retired
  on 2026-07-30. Removed from the candidate list.
- Abuse guard: auto key only after a verified sign-in, one per user, per-IP
  throttle on provisioning, kill switch env flag.

## One integrated flow (workspace + models)

The two layers are one experience, not two features:

1. User signs in with GitHub (G1). That one session carries both identities:
   the DRS user and their GitHub token (server side only).
2. In the Workspace page the user picks a repo + branch (G2) and picks a model
   from the single picker: local Ollama or any enabled cloud provider (P1).
3. The agent panel (G4) sends the conversation to the router with the chosen
   `provider/model`. The router resolves the user's own key (BYOK) or local
   Ollama. The model gets tools executed by the workspace service with the
   user's GitHub token: `list_files`, `read_file`, `search`, `propose_edit`.
4. `propose_edit` never writes. It produces a diff shown in the UI.
5. On approval, the workspace service commits the approved files to a
   `drs-ai/<slug>` branch and opens a PR (G3 write path). Default-branch push
   needs a separate explicit confirmation.

Boundaries that keep it safe: the model never sees any key or token; tools
run server side scoped to the signed-in user and the selected repo; every tool
call and commit is audit-logged; provider failure falls back to the user's
chosen alternative, never silently to another account's key.

## Phases (each ends with verification evidence)

1. **G1 Sign-in**: auth service routes, `github_accounts` model, encryption
   helper, "Continue with GitHub" button, callback page, i18n (en/ar/fr/de).
   Verified with a mock GitHub server end to end, then live once the OAuth
   app exists. **DONE (Dec 5)**: 7 e2e tests pass against the native stack
   (`node --test scripts/e2e/github-oauth.test.cjs`); full browser loop
   (login -> authorize -> callback -> exchange -> signed-in chat) verified
   with headless Chrome screenshots.
2. **G2 Read workspace**: service + gateway route + Workspace page (repo list,
   branch picker, file tree, file viewer). **BACKEND DONE (Dec 5)**: workspace
   endpoints live in the auth service under `/auth/github/workspace/*` (repos,
   branches, directory listing, file read) so token handling stays in one
   service; verified end to end with 2 e2e tests through the gateway against
   the mock GitHub. Frontend page still open.
3. **G3 Write path**: editor, diff view, branch + commit + PR.
4. **G4 AI agent**: the integration point above: agent panel on the repo,
   model from the unified picker, tool loop through the router, diffs,
   approve -> branch + PR. Verified with a mock model first, then a real
   free-tier model once keys exist.
5. **P1 Providers**: per-user encrypted registry, gateway route, merged model
   picker, settings UI, presets (OpenRouter, Gemini, Groq, Cerebras,
   Mistral). Runs in parallel with G2/G3; each provider verified live.
6. **G5 Hardening**: rate limits, error states, token revoke/disconnect,
   tests, docs.

## Needs from the owner

ONE OpenRouter Management API key for the master account (needed for
auto-provisioning), plus free keys for live verification of BYOK providers
(Google AI Studio, Groq, Cerebras, Mistral). Either he pastes them via a
vault link, or he gives the go-ahead to create them through his signed-in
browser session. And registering the OAuth app (client id + secret). Can be done through his
signed-in GitHub session; callback URL depends on where the backend is
deployed (localhost works for development).
