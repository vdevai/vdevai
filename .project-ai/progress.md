# Progress
- Current: 1.0.0 shipped — built/verified for prod (`flavor=prod`, `api.vdevai.com`, `payments=live`, `verify:vsix`); Marketplace/Open VSX uploads done manually from `dist/vdevai-1.0.0.vsix`.
- Cloud deployed (GET /healthz reports version + APP_SHA); Dodo live payments enabled, merchant approved; trust-aware client IP, `409 ALREADY_SUBSCRIBED`, `503 BILLING_MERCHANT_NOT_LIVE`, `/v1/billing/reconcile` shipped.
- Next: rotate `BLOG_GITHUB_TOKEN`; add Marketplace screenshots/GIFs + upload VSIX; legal review of terms/privacy/refund; install updated nginx vhost as root & raise Litestream retention.
- Summary: Apache-2.0 Cline-derived VS Code/CLI agent with optional proprietary Cloud; release verification automated, publication manual.
