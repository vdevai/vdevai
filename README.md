# VdevAI

**Open-source AI coding agent with automatic key rotation** — plan, design, code, test, deliver and deploy inside VS Code without hitting rate-limit walls.

**Tired of AI coding limits?** VdevAI covers the whole workflow — architecture planning, multi-file code generation, automated test runs, diff review, delivery and deployment commands — backed by sub-second key failover (~0.3s), Turn-1 Project Intelligence and local Ollama support.

<p align="center">
  <img src="https://www.vdevai.com/marketplace/1-vdev-ai-coding-agent.png" alt="VdevAI — open-source AI coding agent with automatic key rotation" width="900" />
</p>

<p align="center">
  <a href="https://www.vdevai.com">Website</a> ·
  <a href="https://www.vdevai.com/docs/">Docs</a> ·
  <a href="https://www.vdevai.com/cloud/">VdevAI Cloud</a> ·
  <a href="https://marketplace.visualstudio.com/items?itemName=vdevai.vdevai">VS Code Marketplace</a> ·
  <a href="https://open-vsx.org/extension/vdevai/vdevai">Open VSX</a> ·
  <a href="https://github.com/vdevai/vdevai">GitHub</a>
</p>

<p align="center">
  <strong>Requires VS Code 1.95 or newer</strong> · Apache-2.0 · BYOK needs no account
</p>

## Key Features

* **🚀 End-to-End Engineering Flow (Plan → Design → Code → Test → Deliver → Deploy):** take a feature from architecture design and multi-file implementation through automated test runs, diff verification and deployment commands in one continuous workflow.
* **⚡ Automatic AI Key Rotation (sub-second failover, ~0.3s):** stack free and paid API keys across **40+ providers** (Groq, Google Gemini, OpenRouter, DeepSeek, Anthropic, OpenAI, Mistral and any OpenAI-compatible endpoint). When a key hits a rate limit or quota cap, VdevAI skips it and continues your task instead of pausing.
* **🧠 Project Intelligence:** injects a compact, cache-safe repository snapshot on Turn 1, so the agent already knows your architecture and conventions without burning turns grepping the codebase.
* **🛡️ Plan & Act Modes:** switch between read-only **Plan** mode to review architecture before touching a file, and **Act** mode for autonomous multi-file edits, terminal commands and test verification.
* **🔌 MCP & Tool Ecosystem:** connect Model Context Protocol (MCP) servers, run terminal commands with live shell integration, and review diffs with one-click **View Changes** / **Explain Changes**.
* **🏠 Local-First & Private:** no mandatory account or login. Keys stay encrypted in **VS Code SecretStorage**, there is no telemetry, and optional **Ollama** support lets you work completely offline.
* **☁️ VdevAI Cloud (optional):** zero key setup — sign in with GitHub for **10 free VdevAI Credits**, or upgrade to **VdevAI Cloud Pro ($7.99/month)** with 1,000 Credits/month and hosted **AI-AUTO** + **DEEP** routing. If Cloud is unavailable or your quota runs out, the task continues on your own keys.

## Screenshots

### Live Failover Chain in the Sidebar

Stack multiple keys in priority order with instant status indicators and a local Ollama fallback — no login required.

<p align="center">
  <img src="https://www.vdevai.com/marketplace/2-vdevai-vscode-extension.png" alt="VdevAI sidebar showing a live four-key failover chain" width="900" />
</p>

### Uninterrupted Task Delivery & Test Verification

Groq hit a rate limit mid-task, Gemini 2.5 Flash took over in `0.3s`, the diff landed cleanly and all `14/14` tests passed in a single turn.

<p align="center">
  <img src="https://www.vdevai.com/marketplace/3-vdevai-opensource-coding-agent.png" alt="VdevAI finishing a task after an automatic key rotation, with tests passing" width="900" />
</p>

### Drag-and-Drop AI Key Rotation Settings

Drag rows to set failover priority, verify keys live with **Save & test**, and keep credentials in VS Code SecretStorage.

<p align="center">
  <img src="https://www.vdevai.com/marketplace/4-vdevai-unlimited-coding.png" alt="VdevAI Settings — AI Key Rotation" width="900" />
</p>


## Get Started in 10 Seconds

1. **Install VdevAI** from the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=vdevai.vdevai) or [Open VSX](https://open-vsx.org/extension/vdevai/vdevai) (VSCodium, Cursor, Windsurf).
2. **Add AI keys — or sign in.** Open **Settings → AI Key Rotation** and paste one or more keys (Groq, Google Gemini, OpenAI, DeepSeek, OpenRouter…), or click **Sign in** with GitHub to claim **10 free VdevAI Credits** (GitHub accounts must be at least 30 days old).
3. **Initialize Project Intelligence (optional).** Click the **`PI`** badge in the composer or run `/init-pi` for Turn-1 codebase awareness.

## Documentation

* [Documentation overview](https://www.vdevai.com/docs/)
* [Getting started](https://www.vdevai.com/getting-started/)
* [AI key rotation](https://www.vdevai.com/key-rotation/)
* [Project Intelligence](https://www.vdevai.com/project-intelligence/)
* [Terminal quick fixes](https://www.vdevai.com/troubleshooting/terminal-quick-fixes/)
* [Pricing & plans](https://www.vdevai.com/pricing/)
* [Privacy policy](https://www.vdevai.com/privacy/) — or [`PRIVACY.md`](https://github.com/vdevai/vdevai/blob/main/PRIVACY.md) for the client's on-machine behaviour

## Support

Questions, bugs and feature requests: [vdevai.com/contact](https://www.vdevai.com/contact/) or [GitHub Issues](https://github.com/vdevai/vdevai/issues).
Security reports: please use the private channel described in [`SECURITY.md`](https://github.com/vdevai/vdevai/blob/main/SECURITY.md).

## Developer Setup & Contributing

Build from source:

```bash
npm install
npm install --prefix webview-ui
npm run protos
npm run package          # or: npm run package:prod  (typecheck + lint + prod build + stamp check)
```

Press `F5` in VS Code to launch the Extension Development Host, or install the generated `.vsix` directly:

```bash
code --install-extension vdevai-1.0.0.vsix
```

Useful checks: `npm run check-types`, `npm run test:unit`, `npm run verify:manifest`, `npm run verify:brand`.
See [`CONTRIBUTING.md`](https://github.com/vdevai/vdevai/blob/main/CONTRIBUTING.md) for guidelines.

## License & Attribution

Licensed under the **Apache License 2.0** — see [`LICENSE`](https://github.com/vdevai/vdevai/blob/main/LICENSE).

VdevAI is built on the open-source [Cline](https://github.com/cline/cline) codebase. It is an independent project: **not affiliated with, endorsed by or sponsored by Cline Bot Inc.**, and Cline is a trademark of Cline Bot Inc. See [`NOTICE`](https://github.com/vdevai/vdevai/blob/main/NOTICE) and [`TRADEMARKS.md`](https://github.com/vdevai/vdevai/blob/main/TRADEMARKS.md).

The hosted VdevAI Cloud API and dashboard are separate proprietary software; this repository contains only the Apache-2.0 client (extension, webview UI and CLI).
