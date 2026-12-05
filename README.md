# VdevAI

**VdevAI is an independent AI coding agent for VS Code, built on the open-source Cline codebase and licensed under the Apache License 2.0.**

<p align="center">
  <img src="https://www.vdevai.com/marketplace/1-vdev-ai-coding-agent.png" alt="Other agents stop at HTTP 429 while VdevAI rotates a rate-limited key to the next provider in 0.3s and finishes the task" width="900" />
</p>

VdevAI is not affiliated with, endorsed by or sponsored by Cline Bot Inc. Cline is a trademark of Cline Bot Inc. See [`NOTICE`](./NOTICE) and [`TRADEMARKS.md`](./TRADEMARKS.md).

## Screenshots

**Live failover chain in the sidebar.** Four pooled keys, the active one rotating on a rate limit, Ollama as the offline fallback.

![VdevAI sidebar showing a four-key failover chain with Project Intelligence active](https://www.vdevai.com/marketplace/2-vdevai-vscode-extension.png)

**A real task.** Groq hit a 429, Gemini 2.5 Flash took over in 0.3s, the edit landed and all 14 tests passed — in one uninterrupted turn.

![VdevAI completing a task after an automatic key hop, with the test suite passing in the terminal](https://www.vdevai.com/marketplace/3-vdevai-opensource-coding-agent.png)

**Key rotation settings.** Drag to reorder, blank rows are ignored, and keys stay in VS Code SecretStorage.

![VdevAI Settings → AI Key Rotation with seven failover slots, five ready](https://www.vdevai.com/marketplace/4-vdevai-unlimited-coding.png)

## Current status (4 December 2026)

- The VS Code extension, webview and CLI in this repository are Apache-2.0 and work without a VdevAI account.
- Optional VdevAI Cloud is a single **Pro $7.99/month** plan with 1,000 monthly Credits, AI-AUTO and DEEP routing.
- Version **1.0.0** is the first public release, published to the VS Code Marketplace and Open VSX.
- VdevAI documentation, troubleshooting guides and release notes are published at **https://www.vdevai.com/docs/**.
- Live Dodo payments are enabled; plans and credit packs can be purchased from the extension or the dashboard.

### Pending work

- Legal review of `/terms/`, `/privacy/` and `/refund/` before treating them as final.
- Add Marketplace screenshots/GIFs to this README (absolute URLs only).
- Optional: self-host Google Fonts and deduplicate security headers.

## Documentation

- [Documentation overview](https://www.vdevai.com/docs/)
- [Terminal quick fixes](https://www.vdevai.com/troubleshooting/terminal-quick-fixes/)
- [Terminal integration guide](https://www.vdevai.com/troubleshooting/terminal-integration-guide/)
- [Rules](https://www.vdevai.com/features/rules/)
- [MCP tools](https://www.vdevai.com/mcp/)
- [VdevAI Cloud](https://www.vdevai.com/cloud/)

## What VdevAI is

- **Bring your own keys** — Groq, Gemini, OpenRouter, DeepSeek, OpenAI-compatible endpoints and more, with automatic failover when a key is rate-limited.
- **Project Intelligence** — a compact, repository-scoped `.project-ai/` snapshot injected once per task, so the agent stops re-discovering your architecture and prompts stay small and cacheable.
- **Local models** — optional Ollama support; disabled by default because the local experience depends on your hardware.
- **Optional VdevAI Cloud** — hosted AI-AUTO + DEEP routing on Pro ($7.99/mo) and non-expiring AI credit packs. The extension remains fully usable without a VdevAI account.
- **No mandatory login** — BYOK and local workflows need no VdevAI account, and provider keys stay in VS Code SecretStorage.
- **Open client** — the extension, webview UI and CLI in this repository are Apache-2.0.

## Repository scope

This repository contains:

| Path | Purpose |
|---|---|
| `src/` | VS Code extension host |
| `webview-ui/` | React sidebar and settings UI |
| `cli/` | CLI package |
| `proto/` | Shared gRPC/protobuf contracts |
| `scripts/` | Build, test and brand-verification scripts |
| `assets/` | Icons and brand assets |
| `evals/`, `tests/` | Test fixtures and end-to-end tests |

The hosted **VdevAI Cloud API, dashboard and deployment stack are a separate proprietary repository** and are not part of this Apache-2.0 project. The extension talks to that service only when you choose a paid VdevAI Cloud plan.

## Project Intelligence (`.project-ai/`)

VdevAI keeps a small, repository-scoped snapshot of your project in `.project-ai/` at the workspace root:

| File | Contents | Budget |
|---|---|---|
| `.project-ai/overview.md` | Stack, folder map, build/lint/test commands, entry points | 2,000 chars |
| `.project-ai/patterns.md` | Architecture, state/API conventions, error handling, gotchas, plus a capped `## Recent Decisions` section | 2,500 chars |
| `.project-ai/progress.md` | Rolling log of explicit milestones and next steps (older entries trimmed) | 1,500 chars |

- **Turn-1 injection.** The snapshot is read locally and injected once at the start of a task — and once more right after context compaction. It is never placed in the static system prompt, so the prompt prefix stays identical between turns and prompt caching keeps working.
- **Zero extra AI turns.** Updates are merged locally inside the extension only when a task returns an explicit `<pi_update>` block, and from the existing summary before compaction. Task titles, checklists, touched files and build/commit steps are never synthesized into progress. No standalone "update the memory" request, no extra quota burn.
- **Hard budgets.** 6,000 characters total (~1.5k tokens), automatically reduced to 2,000 when a pooled free key with a tight per-minute cap is active.
- **Same on every plan.** Free, Pro and BYOK behave identically for the agent; there is no plan-based branching.
- **Yours.** `.project-ai/` lives in your repository — commit it to share with your team. Chat transcripts stay in workspace-scoped extension storage and global user rules stay global.

Initialize from the `PI` badge in the chat input, the dismissible banner shown for uninitialized projects, or the `/init-pi` slash command. Initialization writes a deterministic skeleton locally first (zero tokens), then runs one read-only indexing task. At the start of later tasks, if a manifest or lockfile is newer than `overview.md`, its stack/layout/commands/entry-point sections are refreshed locally without an LLM call. Turn the feature off in **Settings → Features → Project Intelligence**, or simply delete the folder.

See [the Project Intelligence guide](https://github.com/vdevai/vdevai/blob/main/docs/project-intelligence.md) for the full guide.

## Install

- [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=vdevai.vdevai) — search for **VdevAI** in the Extensions view.
- [Open VSX](https://open-vsx.org/extension/vdevai/vdevai) — for VSCodium, Cursor, Windsurf and other VS Code forks.
- **From a VSIX** (offline / air-gapped):

```bash
code --install-extension vdevai-1.0.0.vsix
```

To build from source:

```bash
npm install
npm install --prefix webview-ui
npm run protos
npm run package
```

Then install the generated `.vsix`, or press `F5` to launch the Extension Development Host.

## Development

| Command | Purpose |
|---|---|
| `npm run check-types` | Type-check extension, webview and CLI |
| `npm run lint` | Biome lint |
| `npm run test:unit` | Unit tests |
| `npm run test:webview` | Webview tests |
| `npm run build:webview` | Build the sidebar bundle |
| `npm run package` | Produce the `.vsix` |
| `npm run package:prod` | Production build + VSIX (prod/live stamp verified) |
| `npm run verify:manifest` | Marketplace metadata gate (version, icon, categories) |
| `npm run verify:vsix` | Packaged file allowlist + stamp + size |
| `npm run verify:brand` | Verify no upstream branding outside the attribution files |

See [CONTRIBUTING.md](https://github.com/vdevai/vdevai/blob/main/CONTRIBUTING.md) before opening a pull request.

## Architecture

- The extension host owns the provider pool, task loop, tools and storage.
- Provider keys are stored in VS Code **SecretStorage** and are never sent to the webview or to VdevAI Cloud.
- VdevAI Cloud is an optional OpenAI-compatible upstream. The client sends only the request needed for that task; the server enforces plans, quotas and routing.
- The extension falls back to the user's free BYOK / local rotation when a cloud quota is exhausted.

## Security

Please report vulnerabilities privately as described in [`SECURITY.md`](./SECURITY.md). Do not open a public issue for a security problem.

## License and trademarks

- Code in this repository: **Apache License 2.0** — see [`LICENSE`](./LICENSE).
- VdevAI Cloud and the hosted service: separate proprietary software.
- VdevAI names and logos: see [`TRADEMARKS.md`](./TRADEMARKS.md).
- Cline attribution and modification notices: see [`NOTICE`](./NOTICE).

Contributions are accepted under the Apache License 2.0 with a Developer Certificate of Origin sign-off.
