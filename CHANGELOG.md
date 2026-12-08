# Changelog

## [1.0.1] - 2026-12-08

### Changed

- Updated extensions marketplace metadata (display name is now "VdevAI - AI Coding Agent").

## [1.0.0] - 2026-12-04

First public release on the VS Code Marketplace and Open VSX.

- **Automatic AI key rotation** across pooled Anthropic, Google Gemini, OpenAI, OpenRouter, DeepSeek and
  OpenAI-compatible keys, with failover on rate limits (429), 5xx responses, network errors and expired keys.
- **Project Intelligence** — a compact, repository-scoped `.project-ai/` snapshot injected once per task.
- **Plan and Act modes**, BYOK or local Ollama with no mandatory login, and optional VdevAI Cloud plans.
- Requires VS Code 1.95 or newer.

### Added

- VdevAI documentation and troubleshooting pages on `vdevai.com`, including terminal integration, shell integration,
  PowerShell, checkpoints/Git, omitted-code recovery, rules, auto-approve, hooks, worktrees and Claude Code.
- Nine-locale webview i18n foundation and key-parity tests.

### Changed

- Onboarding now surfaces the 10 free VdevAI credits first in step 1, uses “Add all your AI API keys” instead of “Add two or more free keys,” and drops the redundant “64k context” copy. The signed-out home identity now links “Sign in” to Settings → Plan & Usage with “get 10 FREE AI credits.”
- Project Intelligence now keeps `.project-ai/` high-signal: reusable patterns go under `## Conventions`, task decisions are isolated in a capped `## Recent Decisions` section (max 5), and `progress.md` only records explicit `<pi_update>` milestones plus compaction-summary milestones instead of task titles, checklists or build/commit steps. `/init-pi` now blocks every file-mutating or side-effecting tool, and `overview.md` is refreshed deterministically from manifests/lockfiles when they change, without an LLM call.
- Replaced user-facing Cline documentation, wiki, social and marketplace links with VdevAI pages, GitHub issues and
  VdevAI marketplace/Open VSX identifiers.
- VSIX packaging now includes `CHANGELOG.md` and excludes local runtime state and repository memory from the artifact.
- Cleaned activation metadata and declared workspace extension kind for Marketplace/Open VSX compatibility.

### Fixed

- `/init-pi` no longer leaves later follow-ups in the same chat read-only. The indexing guard is released when the indexing turn completes, so edits and commands requested in the completion follow-up are allowed.
- VdevAI now stores all file-backed global state, provider/model selection, workspace state and secrets under `~/.vdevai/data` (or `VDEVAI_DIR`) instead of Cline's `~/.cline/data`. `CLINE_DIR` is ignored and a configured path inside `~/.cline` is rejected, so side-by-side Cline and VdevAI installs can no longer overwrite each other's API provider, model or account state. Optional blob sync also uses `VDEVAI_STORAGE_*` with a `vdevai` bucket default instead of Cline's storage environment/bucket.
- Added a one-time cleanup for unambiguous VdevAI-only keys previously written into Cline's legacy `globalState.json`; removed values are retained only in VdevAI's own store.
- Context compaction now follows Cline's model-specific buffers: 64K → 37K usable, 128K → 98K, 200K → 160K, otherwise `max(window - 40K, 80%)`; auto-condense triggers at 75%, and the context chip reflects the same thresholds.
- Fixed a task-presentation scheduler race that could leave `flushInProgress` true with no promise to await, spinning the extension host at 100% CPU until the task appeared stuck and Cancel/VS Code stopped responding. In-flight flushes now use a single authoritative promise and concurrent `flushNow()` callers are serialized.
- Opening a task from the home screen's Recent list no longer fails silently: cached history rows that fail to initialize are re-read from disk and retried, chat navigation can no longer abort an already-opened task, and failures surface as a visible error with the real message.
- Context usage now normalizes provider token accounting: VdevAI Key Rotation, VdevAI Cloud, OpenAI-compatible and other providers no longer double-count cached prompt tokens (98K real prompt was shown as 188K / 94%), so provider-aware compaction triggers consistently.
- Bounded environment details to 20 open tabs and 10 visible files per request; a 368-tab workspace was re-injecting ~16.5K characters on every tool round and exhausting the context window prematurely.
- Terminal commands now finish from the shell-integration `OSC 633;D` end marker or VS Code's shell-execution end event even when the output stream stays open, with a 5s output-settle fallback for ordinary commands, timeout-bounded clipboard snapshots and a 10s no-output fallback for fast commands. Command completion is posted to the webview immediately, and stream/end-event failures that previously left a finished command on "VdevAI is on it" now settle as an error instead of hanging. The task loader also stops as soon as a command is marked completed until the next API request starts.
- Resuming an interrupted follow-up now pins the latest user request instead of falling back to the original completed task; completion is detected from conversation history rather than the last checkpoint row.
- Aligned context window accounting with Cline: the active model's reported window is the denominator, the 55% mid-task pruning path is removed, and truncation/condensation use Cline's buffer-based `maxAllowedSize`.
- Removed the dormant Cline Kanban upsell and its unused social icon assets.
- Fixed the packaged-docs links so terminal, rules, MCP and checkpoint help points to VdevAI routes.

### Operations

- Live Dodo product IDs, API key and webhook are configured; live payments are enabled.
- Extension packaging is flavor-stamped: a production VSIX refuses to build without live payments and an
  `https://api.vdevai.com` endpoint, and `npm run verify:vsix` proves the artifact's contents before release.

## [0.3.0] - 2026-11-23

### Changed

- VdevAI Cloud has a **single paid plan: Pro at $7.99/month**. It includes both AI-AUTO and DEEP.
- Pro includes **1,000 VdevAI Credits / month** with a 0–100% usage meter, 1 device and 1 concurrent Cloud task.
- DEEP now defaults to **DeepSeek V4 Pro** (`deepseek/deepseek-v4-pro`) at ~**$0.24/active hour** (~11.8h/month).
- The **premium model picker is available on Pro and only in DEEP mode**; choosing AI-AUTO always uses the alias.
- Retired Starter/Max subscriptions are normalized to Pro entitlements instead of being downgraded.

### Added

- Non-expiring VdevAI Credits add-ons: **$5 → 600**, **$10 → 1,250** (default), **$20 → 2,600**, **$50 → 6,750** and **$100 → 14,000**.
- Dashboard credit slider (defaults to $10) and GPT-6.1 Terra in the premium DEEP picker.

### Notes

- Credit packs keep **no hourly or monthly cap** and never expire; an active Pro subscription is required to buy or spend them.

## [0.2.0] - 2026-11-23

### Changed

- Cloud prices are now **Starter $7.99**, **Pro $17.99** and **Max $27.99** per month.
- Monthly AI budgets are **$2.84 / $6.60 / $10.36**; 5-hour bursts are **$0.75 / $1.75 / $2.75**.
- All paid plans use a unified **160k server / 128k client context window**.
- AUTO routes **DeepSeek V4.1 Flash** for both PLAN and ACT on every paid plan.
- Max DEEP routes **Claude Sonnet 5.5**, with GPT-5.6 Terra as a fallback.
- Estimated active hours are now **26.8h / 62.3h / 97.7h** for AUTO; Max DEEP is ~11.8h/month.

### Added

- Optional **$10 AI credit pack** ($3.60 non-expiring credit) with a drawdown ledger.
- Preflight quota reservations to prevent concurrent overspend.
- OpenRouter `session_id` / `prompt_cache_key` sticky routing and exact provider tags.
- Anthropic `cache_control` breakpoints for DEEP caching.
- Mode-aware "estimated hours" in the sidebar and dashboard.

## [0.1.0] - 2026-11-18

### Added

- Optional VdevAI Cloud plans with hosted AUTO / DEEP routing.
- In-process provider pool with ordered keys, failover and prompt budgeting.
- Local Ollama provider (opt-in).
- Device approval and revocation for cloud plans.
- 5-hour burst and monthly usage budgets with estimated active hours.

### Changed

- Starter is now **$6.99/month**; Pro is **$9.99** and Max is **$19.99**.
- Starter and Pro highlight automatic fallback to the user's free BYOK / local
  rotation.
- TURBO was removed; legacy `vdev-turbo` requests map to AUTO.
- The legacy offline Pro license no longer gates paid plans.

### Security

- Provider keys remain in VS Code SecretStorage and are never sent to the
  webview or VdevAI Cloud.
- Upstream analytics/error-reporting integrations were removed.

See the public repository releases for the current build.
