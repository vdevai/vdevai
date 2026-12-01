# Patterns
- Kept ContextWindow top chip as non-interactive status indicator; action now lives in composer ButtonGroup.
- Placed compact icon INSIDE ButtonGroup (right of paperclip) to avoid absolute-positioning overlap.
- Composer bottom-row action icons render inside ButtonGroup styled div in ChatTextArea.tsx.
- Kept change to markup/classes only to avoid logic/prop regressions; preserved truncation with min-w-0.
- Install dev build via vscode-server Stable remote-cli `code --install-extension dist/vdevai-dev.vsix --force`.
- Used CSS-only margin fix (single declaration, single-use class) to minimize regression risk.
- Composer bottom-row spacing lives in webview-ui/src/custom/theme.css (.vd-fontctl, .vd-composer-row).

## Architecture
- Extension host owns provider pool, task loop, tools, storage; React webview talks via gRPC controllers (`proto/cline/*`).
- Key failover: `src/custom/pool/` (FailoverHandler rotates user keys, Ollama last/opt-in) using `error-classify` + `prompt-budget`.
- Project Intelligence (`.project-ai/`): `src/custom/project-intelligence/` storage/detector/skeleton/parsers; injected turn-1 only.
- Cloud client: `src/custom/cloud/` (optional OpenAI-compatible upstream, Pro plan); server is separate proprietary repo.
- Split hosts: `src/hosts/vscode/` vs `src/integrations/*/standalone/` for CLI/standalone reuse.

## Conventions
- Path aliases `@/`, `@core/`, `@shared/`, `@hosts/`; tabs, Biome enforced.
- Tests co-located in `__tests__/*.test.ts(x)`; contract tests replay `fixtures/providers/*.json`.
- Provider errors classified centrally; UI cards driven by typed messages in `src/shared/`.

## Gotchas
- Generated code: `src/generated/`, `proto/descriptor_set.pb` — regenerate via `npm run protos`, do not hand-edit.
- Dev vs prod are separate artifacts/flavors (`src/shared/build/flavor.ts`); dev shows DEV badge and refuses prod packaging.
- Never silently enable Ollama as default fallback; PI must stay turn-1-only for prompt caching.
- `.project-ai/` is opt-in; never written implicitly.
