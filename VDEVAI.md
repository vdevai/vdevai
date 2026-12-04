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
- the client advertises a 128k working context so VdevAI compacts before the server's 160k hard cap;
- AUTO uses DeepSeek V4.1 Flash; DEEP defaults to DeepSeek V4 Pro on every Pro account;
- the client sees a stable alias (`vdev-auto`, `vdev-deep`, or a DEEP-only premium manual id);
- the premium model picker is honored only in DEEP mode; AI-AUTO requests always use the alias;
- on `402 QUOTA_EXCEEDED` the task can continue on the user's free BYOK / Ollama rotation, or draw from a non-expiring AI credit pack: $5 → 600 Credits, $10 → 1,250, $20 → 2,600, $50 → 6,750, $100 → 14,000.

Plan limits, VdevAI Credits balances and device caps are server-authoritative. The client mirrors labels, prices and credit meters only for display. Credit add-ons never expire, bypass sprint caps, and require an active Pro subscription.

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
npm run mock:cloud      # local api.vdevai.com stand-in (sign-in, trial, AI-AUTO)
npm run test:mock:cloud # end-to-end free-trial flow over HTTP
npm run test:live       # only for providers with keys in the environment
npm run verify:brand    # branding/license attribution check
```

In-product diagnostics are available from the command palette: **VdevAI: Run pool diagnostics**.

### Free-trial and Cloud flows on localhost

`scripts/mock-cloud.mjs` implements the device sign-in, `/v1/me`, `/v1/me/usage`,
`/v1/trial/claim`, plans/models, billing and an OpenAI-compatible
`/v1/chat/completions` endpoint, with an in-memory one-time trial ledger. Launch
**VdevAI: Run Extension (local cloud mock)** in the debugger (it starts the mock
and points `VDEVAI_CLOUD_BASE_URL` at it, with a throw-away profile), then:

- sign in → the 10 free credits are claimed automatically after sign-in;
- Settings → Plan & Usage shows `10 / 10 Credits` under **Free trial credits**;
- a chat request spends a credit and the meter moves;
- `POST http://127.0.0.1:8790/__reset` gives the next test a fresh, unclaimed account;
- `POST http://127.0.0.1:8790/__config` with `{"githubAgeDays":10}` reproduces a
  refusal, and `{"trialEnabled":false}` reproduces a disabled trial.

See [`docs/local-cloud-testing.md`](./docs/local-cloud-testing.md) for the full
scenario matrix and the tests that lock each one.

When a real payment succeeds but `/v1/me` still reports `plan: free`, the broken
link is upstream of the extension (webhook URL, signature secret, or the server's
product→plan mapping). `npm run diagnose:dodo -- --email <buyer>` walks the whole
chain against Dodo's API and names the broken link; see
[`docs/dodo-billing-troubleshooting.md`](./docs/dodo-billing-troubleshooting.md).

Dev and production are separate artifacts with separate backends
(`npm run build:dev` → localhost + Dodo test mode, `npm run package:prod` →
api.vdevai.com + live mode). A dev build shows a `DEV · TEST PAYMENTS` badge and
refuses to be packaged as production; see
[`docs/dev-vs-prod-builds.md`](./docs/dev-vs-prod-builds.md).

## Local Ollama: measured limits

On a 2 vCPU CPU-only VM, `qwen2.5:3b` measured roughly 1.5 tok/s prompt evaluation and 1.3 tok/s generation. A real VdevAI prompt took about 125 minutes to reach the first token. Therefore:

- `ollamaEnabled` defaults to **false**;
- the compact prompt variant is available for capable machines;
- any change that silently enables Ollama as a default fallback must be rejected.

## Current operations status (4 December 2026)

- Version **1.0.0** is built and verified for production (`flavor=prod`, `api=https://api.vdevai.com`,
  `payments=live`, `npm run verify:vsix`). Marketplace and Open VSX uploads are done manually from
  `dist/vdevai-1.0.0.vsix`.
- VdevAI docs and troubleshooting are live on `https://www.vdevai.com/docs/`, including terminal, checkpoints,
  rules, auto-approve, hooks, worktrees, MCP and Claude Code pages.
- **Dodo live payments are enabled** (merchant approved). Live checkout, the webhook
  `https://api.vdevai.com/v1/billing/webhook` and the six live product ids are configured; production stays in
  `live_mode`.
- The Cloud API reports its build at `GET /healthz` (`version` + `APP_SHA`), refuses a second active subscription,
  exposes `POST /v1/billing/reconcile` for a dropped webhook, and honours `TRUST_PROXY` for the client IP.
- Provider keys remain in VS Code SecretStorage. No provider keys or Dodo secrets are committed to this repository.

### Pending work

1. Rotate `BLOG_GITHUB_TOKEN` after its earlier exposure in chat tooling.
2. Add Marketplace screenshots/GIFs (absolute URLs) and complete the store uploads.
3. Complete legal review of the site's terms, privacy and refund pages.
4. Install the updated `deploy/nginx-vdevai.conf` on the VPS host (needs root) and raise Litestream retention.
5. Optional: self-host Google Fonts and remove duplicate security headers.

## Legal and brand

The extension is Apache-2.0. Cline attribution and modification notices live in [`NOTICE`](./NOTICE). VdevAI trademarks are addressed in [`TRADEMARKS.md`](./TRADEMARKS.md). The hosted service is proprietary.
