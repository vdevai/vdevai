# Patterns

## Architecture
- Layered init: `extension.ts` → `setupHostProvider()` (HostProvider.initialize) → legacy storage cleanup + `createStorageContext` → `exportVSCodeStorageToSharedFiles` → `initialize()` in `common.ts` (ClineEndpoint, StateManager, ErrorService, webview). HostProvider MUST init before any service.
- Host-agnostic services register in `common.ts`; VS Code-specific commands/webview/bridge in `extension.ts` + `src/hosts/vscode/`.
- Shared file-backed storage (`~/.vdevai/data/`) is source of truth after one-time migration; webview UI talks to extension via typed protobuf RPCs.
- Project Intelligence: `src/custom/project-intelligence/` (storage/detector/skeleton/parsers), `src/core/controller/projectIntelligence/` RPCs, `webview-ui/src/custom/project-intelligence/` UI; turn-1 injection + local `<pi_update>` merge, no extra LLM turns.
- Cloud is optional OpenAI-compatible upstream; keys in SecretStorage; free BYOK/Ollama rotation is fallback. No plan branching in agent behavior.

## Conventions
- Home welcome/sign-in promo styling lives in WelcomeIdentity.css using vd-welcome-* classes with VS Code theme vars plus a green→indigo accent gradient.
- Integration tests require `npm run compile-tests` first (out/ must hold generated protos) and a headless Electron config (`--ozone-platform=headless --no-sandb…
- CLI `npm run test` runs vitest in watch mode; use `vitest --run` for one-shot CI runs.
- Live cloud deploys are file-synced to /opt/vdevai (not a git checkout) then rebuilt with docker compose -f docker-compose.vps.yml up -d --build <service>.
- "At least once" client telemetry uses a version-keyed global state flag set only after a successful send, so failures retry next activation.
- …

## Recent Decisions
- Pro is derived from subscriptions rows (status active/trialing/past_due + current_period_end>now); expired period silently downgrades to free — extend period_e…
- DEV_ALLOW_FAKE_PLAN is prod-locked (affects all users); never use it to grant a single account Pro.
- Cloud plan (free/pro) is server-owned; the extension only reads it from GET /v1/me and normalizes pro/starter/max→pro — no admin endpoint or DB in-repo.
- Granting Pro is a backend/dashboard row change, not a repo change; the client is a passive reader so nothing breaks.
- Kept WelcomeIdentity's signed-out test contract (testid, "Not signed in", promo phrases, single Sign in button) so WelcomeIdentity.test.tsx stays green.
