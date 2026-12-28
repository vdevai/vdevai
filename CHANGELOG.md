# Changelog

## [1.1.1] - 2026-12-28

### Fixed

- DEEP (VdevAI Cloud) premium model picker no longer fails with `400 UNKNOWN_MODEL` for frontier models such as GPT-6.3 Astra.

### Added

- DEEP premium model picker now includes DeepSeek V4.1 Flash, Gemini 4 Carbon, GPT-6.2 Sol, GPT-6.3 Astra, Claude Sonnet 5.6, Claude Opus 5.6 and Claude Fable 5.2, alongside DeepSeek V4 Pro, Kimi K3.1 Pro and the existing premium models.

## [1.0.6] - 2026-12-26

### Fixed

- Install report now identifies the real editor (Cursor, WindSurf, VSCodium, Trae, Google Antigravity) instead of reporting every VS Code fork as "Visual Studio Code". Detection uses env vars, then `vscode.env.uriScheme`, then `appName`.
- Dashboard install-base and IDE mix exclude probe/smoke/test rows.

## [1.0.5] - 2026-12-24

### Changed

- VdevAI Cloud features performance improvements.

### Fixed

- Extension minor bug fixes.

## [1.0.4] - 2026-12-23

### Fixed

- Minor UI bug fixes.

### Changed

- Coding agent improvements.

## [1.0.3] - 2026-12-20

### Fixed

- Bug fixes.

### Changed

- Improvements in user experience.

## [1.0.2] - 2026-12-16

### Fixed

- Compaction no longer sends the agent back to already-completed work. After `summarize_task`, every user message except the first pair is deleted, so the model-written summary was the only record of the active request and a drift there made a follow-up ("3 new tasks") reopen the earlier completed task. The continuation prompt now carries an authoritative, verbatim `ACTIVE USER REQUEST` block extracted deterministically from the conversation history (plus a "requests already completed — do NOT redo" list) that explicitly outranks the summary. Mid-task answers, resume-box instructions, interruptions and tool-denial feedback are treated as part of the current request; a request is only marked completed when an `attempt_completion` actually followed it.
- The summarize prompt again anchors on the newest `<feedback>`/`<user_message>` block instead of the original `<task>`, asks for the current work/next step, and forbids completing the task merely because an earlier checklist is fully checked.
- Follow-ups after a completion start a fresh focus-chain checklist: the stale, fully-checked list from the previous request no longer survives into the new one (or into compaction), which previously let the model conclude the old work was still the task. A missing checklist stays optional, so one-line follow-ups are unaffected.
- Compaction prompt/consumer mismatch from the three-section schema rewrite: `## REQUIRED FILES` is parsed again (the old `9. Required Files:` regex never matched) and Project Intelligence recognizes the `## COMPLETED & VERIFIED TASKS` / `## CURRENT ACTIVE REQUEST` / `## KEY TECHNICAL STATE` headings, so its pre-compaction flush and summary milestones work again.
- The completion double-check now verifies against the current request instead of the original `say: "task"` text.
- The status HUD no longer reports "Task stopped / Resume to continue" while a request is streaming or after a normal tool step. Cancellation is derived only from `api_req_started.cancelReason === "user_cancelled"` (or a legacy `task_cancelled` row) instead of regex-scanning arbitrary message text (the request payload and `read_file` rows embed file contents, so words like "cancelled" flipped the HUD mid-turn). A finished tool/command row now shows "Processing the result".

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

See the public repository releases for the current build.
