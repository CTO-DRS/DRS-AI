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
  Groq, Cerebras, Mistral (free experiment tier). GitHub Models is a
  candidate for signed-in GitHub users and is added only after a real call
  proves the token works there. Existing presets stay.
- **Unified model picker**: `/models` returns local Ollama models plus each
  enabled provider's models, tagged `local` / `cloud:<provider>` with a
  free badge where known. Provider failures never break the local list.
- **Settings page**: add key, test, enable/disable, remove, per provider.
  i18n in en/ar/fr/de. Fresh installs without Ollama can chat with a free key.
- **Gateway**: authenticated `/api/v1/providers` route.
- **Verification rule**: a provider is marked "verified" only after a real
  free-tier chat call succeeds with a real key; unverified providers are
  labelled as such in the docs.

## Phases (each ends with verification evidence)

1. **G1 Sign-in**: auth service routes, `github_accounts` model, encryption
   helper, "Continue with GitHub" button, callback page, i18n (en/ar/fr/de).
   Verified with a mock GitHub server end to end, then live once the OAuth
   app exists.
2. **G2 Read workspace**: service + gateway route + Workspace page (repo list,
   branch picker, file tree, file viewer).
3. **G3 Write path**: editor, diff view, branch + commit + PR.
4. **G4 AI agent**: chat panel with tools (read_file, search, propose_edit)
   using the router; edits are proposals, never auto-applied.
5. **P1 Providers**: per-user encrypted registry, gateway route, merged model
   picker, settings UI, presets (OpenRouter, Gemini, Groq, Cerebras,
   Mistral). Runs in parallel with G2/G3; each provider verified live.
6. **G5 Hardening**: rate limits, error states, token revoke/disconnect,
   tests, docs.

## Needs from the owner

Free API keys for live verification of each provider (OpenRouter, Google AI
Studio, Groq, Cerebras, Mistral), or his go-ahead to create them through his
signed-in browser session. And registering the OAuth app (client id + secret). Can be done through his
signed-in GitHub session; callback URL depends on where the backend is
deployed (localhost works for development).
