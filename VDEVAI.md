# VdevAI architecture

VdevAI is a VS Code AI coding agent derived from the open-source Cline project. This document describes the **client** in this repository. The hosted VdevAI Cloud service is a separate proprietary repository.

## Product tiers

| Tier | What it is | Requires |
|---|---|---|
| 1 | **VdevAI Key Rotation** (`omniroute`) — your own provider keys with failover | free key or BYOK |
| 2 | **VdevAI Cloud** — optional hosted AI-AUTO + DEEP plan | Pro subscription ($7.99/mo) |
| 3 | **Local Ollama** — opt-in local inference | capable local hardware |

Supported key-rotation presets: Gemini, GitHub Models, Groq, OpenRouter, DeepSeek, OpenAI and any OpenAI-compatible custom endpoint.

## Provider behavior

- Keys are tried in the order shown in the UI.
- 429/5xx/quota/auth failures rotate to the next configured key.
- Tool calls, streaming and file edits stay on the same task stream.
- A local Ollama model can be used as an explicit provider; it is never enabled silently as a fallback.

## Project Intelligence (`.project-ai/`)

Repository-scoped facts live in three capped Markdown files at the workspace root:

```
.project-ai/overview.md     stack, layout, commands, entry points        (<= 2,000 chars)
.project-ai/patterns.md     architecture, conventions, gotchas           (<= 2,500 chars)
.project-ai/progress.md     rolling milestones + next steps              (<= 1,500 chars)
```

Design rules (do not regress these):

1. **Turn-1 injection only.** `Task.loadContext()` prepends one `<project_intelligence>` user block on the first API request of a task, and again on the first request after a compaction (`projectIntelligenceInjected` / `projectIntelligenceNeedsReinject` in `TaskState`). It is never added to the system prompt and never re-read mid-task, so the prompt prefix stays byte-identical for prompt caching. Resumed tasks are pre-marked as injected.
2. **Zero extra LLM turns.** Updates are merged locally by the extension at existing boundaries:
   - `attempt_completion` may carry an optional `<pi_update>` block (milestones / decisions / patterns / next). It is stripped from the UI and result, then merged by `recordProjectIntelligenceCompletion`. Fallbacks: `task_progress`, touched files from `clineMessages`, task title.
   - Right before history truncation (`SummarizeTaskHandler`, `CondenseHandler`, and `Task.executePreCompactHook`) `flushProjectIntelligenceBeforeCompaction` parses the existing summary and merges it. This runs independently of `hooksEnabled`.
3. **Hard budgets.** `PI_DEFAULT_BUDGET = 6,000` chars; `PI_POOLED_BUDGET = 2,000` for `omniroute` / compact prompts, because the pool trimmer only shrinks the system prompt. Every read and write path enforces the caps and the rolling trimmer on `progress.md`.
4. **Initialization is cheap.** `initializeProjectIntelligence` writes a deterministic skeleton from manifests (`buildLocalSkeleton`, zero tokens), then starts one read-only indexing task that returns all three files in a single `<pi_init>` block. Only that task (detected by the `[project-intelligence-init]` marker) may write `.project-ai/` from a completion; the extension budget-caps and writes atomically.
5. **No implicit writes.** `mergeIntoProjectIntelligence` refuses to create `.project-ai/`; a repository opts in by initializing (or by committing the folder).
6. **No plan branching.** One setting (`projectIntelligenceEnabled`, default `true`) gates everything.

Code: `src/custom/project-intelligence/` (storage, detector, skeleton, prompt block, parsers), `src/core/controller/projectIntelligence/` (status / initialize / dismiss RPCs), `webview-ui/src/custom/project-intelligence/` (badge, banner, hook).

## Cloud boundary

The extension does not embed upstream model keys for paid plans. When the user selects **VdevAI Cloud (paid plans)**:

- the extension authenticates to `api.vdevai.com` with short-lived tokens;
- the server resolves AI-AUTO/DEEP, enforces the Pro plan, 160k context cap and quota, and calls the upstream provider;
- the client advertises a 128k working context so Cline compacts before the server's 160k hard cap;
- AUTO uses DeepSeek V4.1 Flash; DEEP defaults to DeepSeek V4 Pro on every Pro account;
- the client sees a stable alias (`vdev-auto`, `vdev-deep`, or a DEEP-only premium manual id);
- the premium model picker is honored only in DEEP mode; AI-AUTO requests always use the alias;
- on `402 QUOTA_EXCEEDED` the task can continue on the user's free BYOK / Ollama rotation, or draw from a non-expiring AI credit pack ($5 / $10 / $15 / $20).

Plan limits, budgets, top-up balances and device caps are server-authoritative. The client mirrors labels, prices and estimated hours only for display. Credit packs never expire, bypass the 5-hour/monthly windows, and require an active Pro subscription.

## Key storage

Provider keys are stored in VS Code **SecretStorage** (OS keychain-backed). They are never sent to the webview, VdevAI Cloud, or any analytics service.

## Repository layout

```
src/            extension host, providers, tools, controllers
webview-ui/     React sidebar and settings
proto/          shared protobuf contracts
cli/            CLI package
scripts/        build, test, proto and brand checks
assets/         icons and brand assets
evals/          evaluation fixtures
tests/          test suites
```

The cloud API, dashboard and deploy stack are intentionally not in this repository.

## Testing without a key for every provider

```bash
npm run test:contract   # replay captured provider error bodies
npm run mock:serve      # local OpenAI-compatible mock provider
npm run test:mock       # end-to-end provider ladder over HTTP
npm run test:live       # only for providers with keys in the environment
npm run verify:brand    # branding/license attribution check
```

In-product diagnostics are available from the command palette: **VdevAI: Run pool diagnostics**.

## Local Ollama: measured limits

On a 2 vCPU CPU-only VM, `qwen2.5:3b` measured roughly 1.5 tok/s prompt evaluation and 1.3 tok/s generation. A real VdevAI prompt took about 125 minutes to reach the first token. Therefore:

- `ollamaEnabled` defaults to **false**;
- the compact prompt variant is available for capable machines;
- any change that silently enables Ollama as a default fallback must be rejected.

## Legal and brand

The extension is Apache-2.0. Cline attribution and modification notices live in [`NOTICE`](./NOTICE). VdevAI trademarks are addressed in [`TRADEMARKS.md`](./TRADEMARKS.md). The hosted service is proprietary.
