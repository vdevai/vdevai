# VdevAI

**VdevAI is an independent AI coding agent for VS Code, built on the open-source Cline codebase and licensed under the Apache License 2.0.**

VdevAI is not affiliated with, endorsed by or sponsored by Cline Bot Inc. Cline is a trademark of Cline Bot Inc. See [`NOTICE`](./NOTICE) and [`TRADEMARKS.md`](./TRADEMARKS.md).

## What VdevAI is

- **Bring your own keys** — Groq, Gemini, OpenRouter, DeepSeek, OpenAI-compatible endpoints and more, with automatic failover when a key is rate-limited.
- **Local models** — optional Ollama support; disabled by default because the local experience depends on your hardware.
- **Optional VdevAI Cloud** — hosted AUTO / DEEP routing with transparent usage budgets. The extension remains fully usable without a VdevAI account.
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

## Install

Published builds will be available from the VS Code Marketplace and Open VSX. To build from source:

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
| `npm run verify:brand` | Verify no upstream branding outside the attribution files |

See [`CONTRIBUTING.md`](./CONTRIBUTING.md) before opening a pull request.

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
