# Patterns

## Architecture
- Layered init: `extension.ts` → `setupHostProvider()` (HostProvider.initialize) → legacy storage cleanup + `createStorageContext` → `exportVSCodeStorageToSharedFiles` → `initialize()` in `common.ts` (ClineEndpoint, StateManager, ErrorService, webview). HostProvider MUST init before any service.
- Host-agnostic services register in `common.ts`; VS Code-specific commands/webview/bridge in `extension.ts` + `src/hosts/vscode/`.
- Shared file-backed storage (`~/.vdevai/data/`) is source of truth after one-time migration; webview UI talks to extension via typed protobuf RPCs.
- Project Intelligence: `src/custom/project-intelligence/` (storage/detector/skeleton/parsers), `src/core/controller/projectIntelligence/` RPCs, `webview-ui/src/custom/project-intelligence/` UI; turn-1 injection + local `<pi_update>` merge, no extra LLM turns.
- Cloud is optional OpenAI-compatible upstream; keys in SecretStorage; free BYOK/Ollama rotation is fallback. No plan branching in agent behavior.

## Conventions
- Live cloud deploys are file-synced to /opt/vdevai (not a git checkout) then rebuilt with docker compose -f docker-compose.vps.yml up -d --build <service>.
- "At least once" client telemetry uses a version-keyed global state flag set only after a successful send, so failures retry next activation.
- Import aliases `@/` and `@hosts/`; command IDs via `BRAND.commandPrefix` in `registry.ts` (must match package.json).
- Logging via `Logger`; errors surfaced through `HostProvider.window.showMessage`.
- Tests colocated `__tests__/` (mocha/chai/sinon unit, vitest webview/CLI, vscode-test integration, Playwright e2e).

## Gotchas
- Generated: `src/generated/`, `src/shared/proto/`, `proto/cline/state.proto` — regenerate via `npm run protos`; do not hand-edit.
- `check-types` and `package` run `protos` first; proto lint (`scripts/proto-lint.sh`) is part of lint.
- Dev vs prod are separate artifacts/backends; dev build shows `DEV · TEST PAYMENTS` badge and refuses prod packaging.
- No upstream Cline branding outside `NOTICE`/attribution files (`verify:brand` enforces).

## Recent Decisions
- Admin dashboard IDE mix is sourced from install_events (all installs), not promo_events.
- IDE analytics intentionally split: install_events = whole install base (promo-free, at-least-once per version); promo_events = milestone funnel only.
