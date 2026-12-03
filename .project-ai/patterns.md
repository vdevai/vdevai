# Patterns
## Architecture
- Layered: `src/hosts/` (per-host adapters: vscode, standalone) → `HostProvider` initialized in `src/extension.ts` before any service; host-agnostic logic lives in `src/core/` and `src/shared/`.
- Extension host owns provider pool, task loop, tools, storage. Webview talks to host via gRPC-style protobuf RPC in `proto/` (controller-per-topic under `src/core/controller/`).
- Storage: shared file-backed stores under `~/.vdevai/data/` via `createStorageContext`; provider API keys live in VS Code SecretStorage (never sent to webview or analytics).
- Provider failover: keys tried in UI order, 429/5xx/quota/auth rotate to next key on the same task stream.
- Optional VdevAI Cloud (`api.vdevai.com`) is an OpenAI-compatible upstream; plan/quota is server-authoritative, client shows aliases (`vdev-auto`/`vdev-deep`).
- Project Intelligence: `.project-ai/{overview,patterns,progress}.md`, injected once at turn 1 and after compaction, never in system prompt (keeps prompt cache stable). Code in `src/custom/project-intelligence/`.
## Conventions
- Biome for lint/format (tabs, no semicolons style enforced by `biome.jsonc`); `--no-errors-on-unmatched`.
- Tests sit in `__tests__/` next to source with `*.test.ts(x)`; extension uses mocha+chai+sinon, webview/cli use vitest.
- Errors surfaced via `HostProvider.window.showMessage` and `Logger` (`@/shared/services/Logger`), not console.
## Gotchas
- Generated code (`src/generated/`, `src/shared/proto`, proto TS) must not be hand-edited — regenerate with `npm run protos`; post-protos step runs biome format.
- `webview-ui` and `cli` have separate `tsconfig`/lockfiles; root `check-types` chains all three.
- Dev vs prod artifacts differ (localhost + Dodo test mode vs api.vdevai.com + live payments); dev build refuses production packaging (`npm run verify:flavor`, `scripts/package-flavor.mjs`).
- Do not add upstream Cline branding — attribution only in `NOTICE`/`TRADEMARKS.md`; `npm run verify:brand` enforces it.
- Ollama must never be enabled as an implicit fallback (`ollamaEnabled` default false).
