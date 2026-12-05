# Firebase sign-in (Google via Firebase Authentication)

DRS AI supports "Continue with Google" through Firebase Authentication, next to
email/password and GitHub OAuth.

## Setup (Firebase console)

1. Create (or reuse) a Firebase project in the owner's console - the live one is
   `drs-ai-6e5ad` on the cto-drs account, Spark plan (free), Google Analytics
   and Gemini disabled.
2. Authentication -> Sign-in method -> enable **Google** (public-facing name,
   support email). Email/Password stays off: DRS AI has its own password auth.
3. Project Overview -> Add app -> Web -> register the app (the live web app is
   `drs-ai-web`).
4. Production domains: Authentication -> Settings -> Authorized domains - add
   the public frontend domain (`localhost` is allowed by default for dev).

## Server configuration (auth service, env only - never commit values)

- `FIREBASE_PROJECT_ID` - required.
- `FIREBASE_WEB_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_WEB_APP_ID` - public
  client config, served to the SPA by `GET /auth/firebase/config`.
- No service account is needed for sign-in: `verifyIdToken` checks the JWT
  signature against Google's public certs. `FIREBASE_SERVICE_ACCOUNT_JSON`
  (base64) or `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY` are only needed
  for privileged admin calls.
- `FIREBASE_AUTH_EMULATOR_HOST` (dev/e2e only) points firebase-admin at the
  Auth emulator; unsigned emulator tokens are then accepted.

## Flow

SPA -> Firebase JS SDK `signInWithPopup(GoogleAuthProvider)` -> ID token ->
`POST /auth/firebase` -> server verifies the token -> links by verified email
(accounts with 2FA must link from password sign-in) or creates the user ->
issues DRS tokens. Firebase UIDs are stored in `firebase_accounts`; no Google
token ever reaches the client.

## Tests

`scripts/e2e/firebase-auth.test.cjs` runs against the auth service with
`FIREBASE_AUTH_EMULATOR_HOST` set (a tiny stub serves the lookup endpoints):
sign-in, repeat-link, unverified-email rejection, garbage-token rejection,
config endpoint. Run with the native stack (`scripts/e2e/start-native-stack.sh`).
