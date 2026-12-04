# Progress
- 1.0.0 is built and verified for production (`flavor=prod`, `api.vdevai.com`, `payments=live`, `npm run verify:vsix`); Marketplace/Open VSX uploads are manual from `dist/vdevai-1.0.0.vsix`.
- Cloud API deployed at commit `d82be55` (`GET /healthz` reports version + `APP_SHA`); Dodo live payments are enabled and the merchant is approved.
- Shipped in this release: trust-aware client IP (`TRUST_PROXY`, last XFF hop, nginx overwrite), `409 ALREADY_SUBSCRIBED` on a second checkout, `503 BILLING_MERCHANT_NOT_LIVE` with the provider code, `POST /v1/billing/reconcile`, production-only Docker dependencies, www canonicals and a 29-URL sitemap.
- Next steps: rotate `BLOG_GITHUB_TOKEN`; add Marketplace screenshots/GIFs and upload the VSIX; legal review of terms/privacy/refund; install the updated nginx vhost on the VPS as root and raise Litestream retention.
- Summary: Apache-2.0 Cline-derived VS Code/CLI agent with optional proprietary Cloud; release verification is automated, publication is a manual upload.
