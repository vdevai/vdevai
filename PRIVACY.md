# Privacy

This document covers the VdevAI VS Code extension and CLI in this repository.
The hosted VdevAI Cloud service is covered by a separate privacy policy.

## BYOK and local use

- VdevAI does not require a VdevAI account for BYOK or local Ollama use.
- Provider API keys are stored in VS Code **SecretStorage** (OS keychain-backed).
- Keys are never sent to the webview or to VdevAI Cloud.
- VdevAI does not include upstream telemetry, analytics or error-reporting
  integrations.

## Optional VdevAI Cloud

If you sign in and select a VdevAI Cloud plan, the extension sends the prompt and
completion request needed for that task to `api.vdevai.com`. The server enforces
plans, quotas and routing. The hosted service's data handling is described in the
VdevAI Cloud privacy policy published on vdevai.com.

## Local diagnostics

The **VdevAI: Run pool diagnostics** command runs read-only provider checks and
writes a report to the local output channel. It does not upload the report.

## Contact

Privacy questions: **support@vdevai.com**. Security reports: see
[`SECURITY.md`](./SECURITY.md).
