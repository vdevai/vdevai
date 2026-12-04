# Security review — 1.0.0 launch

Scope: the VS Code extension in this repository, the VdevAI Cloud API and
dashboard (`vdevai-cloud`), and the public site (`vdevai-site`). Reviewed on
2026-12-04.

## Secrets

- No secret is committed. `git grep` for Dodo, Brevo, GitHub, Anthropic, OpenAI
  and Google key patterns returns only fixtures (`xkeysib-test`, `sk-ant-test`)
  and the environment-validation code.
- `server/.env` and `deploy/.env` are mode `600` and git-ignored; the production
  values live only on the VPS.
- Provider keys stay in VS Code SecretStorage. The extension does not log them
  (`grep` over `console.log`/`Logger.info` finds no key or token values).
- `TelemetryProviderFactory` registers only `NoOpTelemetryProvider`, so
  `PRIVACY.md` ("no upstream telemetry") is accurate.

## Fixed before launch

| Item | Change |
| --- | --- |
| `simple-git` RCE advisory (≤4.0.0) | Upgraded 3.27 → **4.1.0**. v4 has no default export, so the seven call sites now use the named `simpleGit` import. |
| `shell-quote` quoting/ReDoS | 1.8.x → **1.12.0** (the agent's terminal-command parser). |
| `axios` auth-bypass/proxy advisories | 1.15.0 → **1.22.0**; one call site now narrows the header type. |
| `undici` TLS/header advisories | 7.16 → **7.30.3**. |
| `image-size` parser DoS | 2.0.2 → **2.3.0**. |
| `cross-spawn` Windows argument injection | `overrides: ^7.0.7`. |
| `proxy-addr` IP spoofing | `overrides: ^2.0.8`. |
| `ws` memory-disclosure/DoS | `overrides: ^8.23.1`. |
| Production image shipped dev tooling | New `prod-deps` Docker stage (`npm ci --omit=dev`) and an explicit prune of `vitest`/`tinypool`, which `better-auth` pulls in as a peer dependency. |
| Spoofable client IP | `TRUST_PROXY` is now honoured; headers are ignored unless trusted, `X-Real-IP` wins, and only the **last** `X-Forwarded-For` hop is used. nginx overwrites both headers. |
| Duplicate subscription on re-checkout | `/v1/billing/checkout` returns `409 ALREADY_SUBSCRIBED` when an active subscription exists. |
| Unactionable provider failures | `MERCHANT_NOT_LIVE` maps to `503 BILLING_MERCHANT_NOT_LIVE` with the provider code; other failures keep `providerCode`/`providerMessage`. |
| Dropped webhook recovery | `POST /v1/billing/reconcile` re-reads Dodo state and applies it through the same idempotent applier as the signed webhook. |

Extension production dependencies: **4 critical → 0**, 39 high → 34.

## Accepted risks

| Package | Severity | Why it is accepted | Revisit |
| --- | --- | --- | --- |
| Transitive AWS/GCP/OpenTelemetry/gRPC/puppeteer/sharp per warnings (34 high in the extension tree) | high | Not reachable on the default BYOK/Cloud path; they exist for optional Bedrock/Vertex/browser features. Upgrading the whole upstream tree days before a release is riskier than the findings. | Every minor release; Dependabot security PRs are enabled |
| `zod` v3 memory exhaustion (server, extension) | high | Fix requires zod 4 (breaking). Every request body is size-capped (64 KB auth, 4 MB chat, 8 MB image, 256 KB webhook), which bounds the input. | Scheduled zod 4 migration after 1.0.0 |
| `vite` dev-server advisories | high | Build-time only; never shipped or exposed. | With the next webview dependency bump |

## Operational items (manual, not code)

1. Rotate `BLOG_GITHUB_TOKEN` (the previous value was exposed in chat tooling).
2. Enable 2FA on GitHub, Eclipse/Open VSX and Dodo; enable Dependabot alerts,
   secret scanning and push protection in both GitHub repositories.
3. Confirm the Litestream R2 bucket is private, raise `retention` beyond 72h, and
   perform one restore drill.
4. Verify the Marketplace "verified publisher" domain after the first publish.

## Re-checking

```bash
npm audit --omit=dev                     # extension
cd server && npm audit --omit=dev        # API
npm run verify:manifest && npm run verify:vsix
```

`npm run verify:vsix` also fails if a source map, test fixture, `.project-ai/`
file or source file is ever packaged.
