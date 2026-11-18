# Changelog

## [0.1.0] - 2026-11-18

### Added

- Optional VdevAI Cloud plans with hosted AUTO / DEEP routing.
- In-process provider pool with ordered keys, failover and prompt budgeting.
- Local Ollama provider (opt-in).
- Device approval and revocation for cloud plans.
- 5-hour burst and monthly usage budgets with estimated active hours.

### Changed

- Starter is now **$6.99/month**; Pro is **$9.99** and Max is **$19.99**.
- Starter and Pro highlight automatic fallback to the user's free BYOK / local
  rotation.
- TURBO was removed; legacy `vdev-turbo` requests map to AUTO.
- The legacy offline Pro license no longer gates paid plans.

### Security

- Provider keys remain in VS Code SecretStorage and are never sent to the
  webview or VdevAI Cloud.
- Upstream analytics/error-reporting integrations were removed.

See the public repository releases for the current build.
