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
5. **G5 Hardening**: rate limits, error states, token revoke/disconnect,
   tests, docs.

## Needs from the owner

Registering the OAuth app (client id + secret). Can be done through his
signed-in GitHub session; callback URL depends on where the backend is
deployed (localhost works for development).
