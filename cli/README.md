# VdevAI CLI

The VdevAI CLI shares the agent core with the VS Code extension. It is useful for
terminal-first workflows and automation.

```bash
npm install -g @vdevai/cli
vdevai --help
```

Until the package is published, build it locally:

```bash
npm run cli:build
node cli/dist/cli.mjs --help
```

The CLI supports the same provider pool, local models and optional VdevAI Cloud
plans as the extension. Provider keys are stored in the same local secret store
used by the extension; do not pass keys as command-line arguments in shared
shells or CI logs.

## Data directories

New installs use `~/.vdevai`. Existing CLI users with `~/.cline` data continue to
use it until `~/.vdevai` exists. `VDEVAI_DATA_DIR`, `VDEVAI_LOG_DIR` and
`VDEVAI_DIR` override the defaults; the legacy `CLINE_*` variables are still
read for migration.

## Development

```bash
npm run cli:build
npm run cli:test
npm run cli:watch
```

See [`../CONTRIBUTING.md`](../CONTRIBUTING.md) for contribution and DCO rules.

## Documentation and support

- [VdevAI documentation](https://vdevai.com/docs/)
- [CLI guide](https://vdevai.com/cli/)
- [Terminal troubleshooting](https://vdevai.com/troubleshooting/terminal-integration-guide/)
- [Report an issue](https://github.com/vdevai/vdevai/issues)

The extension/CLI package is built and verified for release but has not yet been
published. The hosted VdevAI Cloud service is optional; live Dodo checkout is
waiting on merchant verification/KYC approval.
