# Contributing to VdevAI

Thanks for helping improve VdevAI. By participating, you agree to the
[Code of Conduct](./CODE_OF_CONDUCT.md).

## Scope

This repository is the **open-source VS Code extension and client**. The hosted
VdevAI Cloud API, dashboard and deployment stack are a separate proprietary
repository. Please do not open issues or pull requests here for cloud-only
billing, deployment or customer-account problems.

## Before you start

- Search existing issues and discussions first.
- For a bug, include VS Code version, VdevAI version, provider/model, and the
  relevant output-channel log with secrets removed.
- For a feature, open an issue describing the use case before a large PR.
- For a security issue, follow [SECURITY.md](./SECURITY.md) and do **not** open a
  public issue.

## Development setup

```bash
git clone git@github.com:vdevai/vdevai.git
cd vdevai
npm install
npm install --prefix webview-ui
npm run protos
npm run check-types
```

Press `F5` to launch the Extension Development Host. Useful checks:

```bash
npm run lint
npm run test:unit
npm run test:webview
npm run test:contract
npm run build:webview
npm run package
npm run verify:brand
```

The public documentation lives at https://vdevai.com/docs/. Terminal, rules,
MCP, checkpoint and Claude Code help should link there rather than to upstream
Cline documentation.

## Pull requests

- Keep changes focused and explain the user-facing reason.
- Add or update tests where behavior changes.
- Run the checks above before requesting review.
- Use a Developer Certificate of Origin sign-off:

```bash
git commit -s -m "fix: explain the change"
```

The sign-off certifies that you have the right to submit the contribution under
the project's license. See https://developercertificate.org/.

## License

By contributing, you agree that your contribution is licensed under the Apache
License 2.0, the same license as this repository. No separate CLA is required.

## Branding

Do not add upstream Cline logos, names or marketing copy. Factual attribution to
Cline belongs in `NOTICE` and `README.md`. For VdevAI marks, see
[TRADEMARKS.md](./TRADEMARKS.md).
