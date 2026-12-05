# Service audit (Phase A)

Date: 2026-12-05. Method: fresh `npm install`/`npm ci` + `npm run build` per service.

| Service | Install | Build | Test script |
|---|---|---|---|
| advanced-memory | ok | ok | yes |
| auth | ok | ok | no |
| auto-agent | ok | ok | no |
| auto-builder | ok | ok | yes |
| cli | ok | ok | no |
| code-interpreter | ok | ok | no |
| cognitive-ai | ok | no-build-script | yes |
| cultural-localization | ok | no-build-script | yes |
| cybersecurity | ok | ok | no |
| dashboard | ok | ok | no |
| desktop-app | deferred | deferred | - |
| distributed-deployment | ok | no-build-script | no |
| edge-optimizer | ok | ok | no |
| federated-learning | ok | no-build-script | no |
| files | ok | ok | no |
| frontend | ok | ok | no |
| gateway | ok | ok | yes |
| git-automator | ok | ok | no |
| gpu-acceleration | ok | no-build-script | no |
| gpu-mig | ok | no-build-script | no |
| human-interaction | ok | no-build-script | yes |
| hybrid-rag | ok | ok | no |
| llm-guardrail | ok | ok | yes |
| memory | ok | ok | no |
| mobile-app | deferred | deferred | - |
| multi-model | ok | ok | yes |
| multi-region-replication | ok | no-build-script | no |
| oauth-oidc | ok | no-build-script | no |
| orchestrator | ok | ok | no |
| plugin-system | ok | ok | no |
| polyglot-interpreter | ok | ok | no |
| quantum-security | ok | no-build-script | yes |
| router | ok | ok | yes |
| security-sandbox | ok | ok | yes |
| self-awareness | ok | no-build-script | yes |
| self-healing | ok | no-build-script | yes |
| skills | ok | ok | yes |
| telegram-bot | ok | ok | no |
| ultra-efficiency | ok | no-build-script | yes |
| voice | ok | ok | no |
| web3-mesh | ok | no-build-script | yes |
| workflow-engine | ok | ok | no |

Build-verified: 26 services · plain-JS (no build step, install-verified only): 14 · failing: 0 · deferred: 2.

Fixes applied during this audit: simple-git v4 named-export import (git-automator), zod v4 two-argument `z.record` (hybrid-rag, security-sandbox).
