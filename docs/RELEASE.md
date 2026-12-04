# Release runbook (1.0.0)

Two registries, one artifact, uploaded by hand. The goal is that the file a user
installs is byte-identical to the file that passed verification — no rebuild
between "verified" and "published".

## 0. One-time account setup

| Registry | Requirement |
| --- | --- |
| VS Code Marketplace | Publisher `vdevai` exists at <https://marketplace.visualstudio.com/manage> |
| Open VSX | Eclipse account + signed Publisher Agreement + namespace `vdevai` at <https://open-vsx.org> |

No PAT is needed for the manual flow. `scripts/publish-marketplace.mjs` exists
only if you later want CLI publishing (`VSCE_PAT` / `OVSX_PAT`).

## 1. Build and verify

```bash
npm ci && npm ci --prefix webview-ui
npm run verify:manifest      # metadata, icon geometry, categories, keywords
npm run verify:brand         # no upstream identifiers in the manifest
npm run verify:release -- --skip-tag
npm run package:prod         # typecheck + lint + prod build + VSIX + stamp check
npm run verify:flavor        # dist/build-info.json must be prod/live
npm run verify:vsix          # packaged file allowlist, stamp, size
```

Expected output:

```
✔ Manifest verified: vdevai.vdevai@1.0.0 (3 categories, 8 keywords, engine ^1.95.0)
✔ Release verified: v1.0.0 (changelog entry present, README images absolute)
verified vdevai-1.0.0.vsix: flavor=prod api=https://api.vdevai.com
✔ VSIX verified: dist/vdevai-1.0.0.vsix
  files: 50  vsix: 9.5 MB  unpacked: 51.0 MB
```

`npm run verify:vsix` is the gate that matters: it fails if the artifact carries
sources, tests, fixtures, `.project-ai/`, source maps, a non-`prod` stamp, or a
version that disagrees with `package.json`.

## 2. Clean-machine smoke test

Install the *artifact*, not the source tree, into a throwaway profile:

```bash
code --user-data-dir /tmp/vdevai-fresh --extensions-dir /tmp/vdevai-fresh/ext \
     --install-extension dist/vdevai-1.0.0.vsix
```

Then, in both light and dark themes:

1. Onboarding renders; adding a BYOK key saves and survives a reload.
2. Zero-key path: a task without a VdevAI account still runs on a free key.
3. **Sign in to VdevAI Cloud** completes via the browser device flow.
4. Cloud task runs in AI-AUTO and in DEEP.
5. Key rotation: force a 429 on the first key and confirm failover continues.
6. `/init-pi` builds `.project-ai/` read-only and releases the guard afterwards.
7. A terminal command finishes (shell integration) rather than hanging.
8. Plan & Usage shows the right plan and credits.
9. Remote SSH / WSL: webview assets, CSP and icons load.

## 3. Publish manually

1. **VS Code Marketplace** → <https://marketplace.visualstudio.com/manage> →
   publisher `vdevai` → *New extension* → *Visual Studio Code* →
   upload `dist/vdevai-1.0.0.vsix`.
2. **Open VSX** → <https://open-vsx.org> → *Publish Extension* → upload the same
   file (namespace `vdevai`).
3. Check the rendered listing: icon, gallery banner, README, categories,
   Release notes tab (from `CHANGELOG.md`).

## 4. Post-publish checks

```bash
code --install-extension vdevai.vdevai          # from the Marketplace
npx ovsx get vdevai.vdevai                       # from Open VSX
curl -s https://api.vdevai.com/healthz           # {"ok":true,"version":...}
```

Then confirm the paid path end to end (see section 6) before announcing.

## 5. README screenshots (when they are ready)

Host the files at `vdevai-site/public/marketplace/` and reference them with
absolute URLs — relative paths break on the Marketplace web page:

```html
<p align="center">
  <img src="https://www.vdevai.com/marketplace/hero-demo.gif" alt="Automatic AI key rotation" width="900" />
</p>

| Key rotation | Project Intelligence | Plan & Act | Cloud plan |
| --- | --- | --- | --- |
| ![key rotation](https://www.vdevai.com/marketplace/key-rotation.gif) | ![project intelligence](https://www.vdevai.com/marketplace/project-intelligence.png) | ![plan and act](https://www.vdevai.com/marketplace/plan-act.png) | ![plan and usage](https://www.vdevai.com/marketplace/cloud-plan-usage.png) |
```

`npm run verify:release` fails if a relative image path ever lands in
`README.md`.

## 6. Paid path verification (Dodo live)

Run against the VPS deployment:

```bash
cd /opt/vdevai/deploy && docker compose -f docker-compose.vps.yml exec api \
  node -e "const e=process.env;console.log(e.DODO_PAYMENTS_ENVIRONMENT, ['DODO_PRODUCT_PRO','DODO_PRODUCT_TOPUP_5','DODO_PRODUCT_TOPUP_10','DODO_PRODUCT_TOPUP_20','DODO_PRODUCT_TOPUP_50','DODO_PRODUCT_TOPUP_100'].filter(k=>!e[k]).join(',')||'all 6 product ids present')"
```

```bash
cd vdev-ai-agent
DODO_API_KEY=dodo_live_... npm run diagnose:dodo -- --email <buyer@example.com>
# expect: ✓ entitlement chain looks healthy
```

Then: buy Pro with a real card, confirm Dodo's webhook log shows `200`, confirm
`GET /v1/me` reports `pro` within a second of focusing the editor, and buy a $5
credit pack and watch the dashboard's "Confirming your payment" resolve.

If a webhook is ever missed, the extension and dashboard can call
`POST /v1/billing/reconcile` (idempotent) instead of a manual grant.

## 7. Subsequent releases

1. Bump `version` in `package.json` and add a `## [x.y.z] - YYYY-MM-DD` section
   to `CHANGELOG.md` (the workflow refuses to release without it).
2. `git tag vX.Y.Z && git push origin vX.Y.Z` → the release workflow re-runs
   every gate, uploads the VSIX + `sha256sums.txt`, and opens the GitHub Release.
3. Download the artifact from the Release and upload it to both registries.

Risky changes can go to the pre-release channel first:

```bash
npm run publish:marketplace:prerelease   # needs VSCE_PAT / OVSX_PAT
npm run publish:marketplace:nightly -- --dry-run
```

Rollback: publish a fixed patch version. Avoid `vsce unpublish` — it removes the
install path for everyone who has not updated yet.
