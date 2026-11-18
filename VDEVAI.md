# VdevAI architecture

VdevAI is a VS Code AI coding agent derived from the open-source Cline project. This document describes the **client** in this repository. The hosted VdevAI Cloud service is a separate proprietary repository.

## Product tiers

| Tier | What it is | Requires |
|---|---|---|
| 1 | **VdevAI Key Rotation** (`omniroute`) — your own provider keys with failover | free key or BYOK |
| 2 | **VdevAI Cloud** — optional hosted AUTO / DEEP plans | paid VdevAI Cloud subscription |
| 3 | **Local Ollama** — opt-in local inference | capable local hardware |

Supported key-rotation presets: Gemini, GitHub Models, Groq, OpenRouter, DeepSeek, OpenAI and any OpenAI-compatible custom endpoint.

## Provider behavior

- Keys are tried in the order shown in the UI.
- 429/5xx/quota/auth failures rotate to the next configured key.
- Tool calls, streaming and file edits stay on the same task stream.
- A local Ollama model can be used as an explicit provider; it is never enabled silently as a fallback.

## Cloud boundary

The extension does not embed upstream model keys for paid plans. When the user selects **VdevAI Cloud (paid plans)**:

- the extension authenticates to `api.vdevai.com` with short-lived tokens;
- the server resolves AUTO/DEEP, enforces the plan, context cap and quota, and calls the upstream provider;
- the client sees a stable alias (`vdev-auto`, `vdev-deep`, or a Max-only manual id);
- on `402 QUOTA_EXCEEDED` the task can continue on the user's free BYOK / Ollama rotation.

Plan limits, budgets and device caps are server-authoritative. The client mirrors labels and prices only for display.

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
