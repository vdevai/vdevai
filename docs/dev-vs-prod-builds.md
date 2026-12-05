# Dev build vs production build

Two artifacts, one codebase: a **dev** build that is allowed to touch test-mode
payments and localhost OAuth, and a **prod** build that only ever talks to
`api.vdevai.com`. The flavor is baked into the bundle, so an installed VSIX needs
no environment variables.

## Current status (4 December 2026)

Version 1.0.0 is built, verified and published from a production artifact
(`flavor=prod`, `api=https://api.vdevai.com`, `payments=live`). The earlier
`403 MERCHANT_NOT_LIVE` blocker is resolved: the live Dodo merchant is approved
and live checkout is enabled. See
[`dodo-billing-troubleshooting.md`](./dodo-billing-troubleshooting.md#6-live-merchant-activation-block-2026-11-29)
for the original incident and how it was triaged.

`npm run verify:vsix` now also proves the packaged file list, so a dev artifact
or a stray file cannot be uploaded by mistake.

## The three layers (why one flag is not enough)

| Layer | Dev | Prod | Decided by |
| --- | --- | --- | --- |
| Extension bundle | dev | prod | `VDEVAI_FLAVOR` at build time (this repo) |
| Backend env | `dodo_test_*`, dev DB, localhost OAuth redirect | `dodo_live_*`, prod DB | the API deployment |
| Dodo dashboard | test-mode endpoint + test secret | live-mode endpoint + live secret | Dodo dashboard |

The extension can only see layer 1, and layer 1 is baked in, so it can **detect**
a disagreement: if a prod build receives a `test.checkout.dodopayments.com` URL
(or a dev build receives `checkout.dodopayments.com`) it shows a warning before
the browser opens. That is exactly the mismatch that produced "payment
succeeded, plan stayed Free" — see
[`dodo-billing-troubleshooting.md`](./dodo-billing-troubleshooting.md).

## Commands

```bash
npm run build:dev      # extension + webview, http://localhost:8787, TEST payments
npm run build:prod     # minified, https://api.vdevai.com, LIVE payments
npm run package:dev    # build + dist/vdevai-dev.vsix (stamp verified)
npm run package:prod   # check-types + lint + build + dist/vdevai-<version>.vsix (stamp verified)
npm run verify:flavor  # publish guard: dist must be a prod build
```

`dist/build-info.json` is the receipt for an artifact and ships inside the VSIX:

```json
{
  "flavor": "dev",
  "extensionId": "vdevai.vdevai",
  "version": "0.1.0",
  "cloudBaseUrl": "http://localhost:8787",
  "cloudAppUrl": "http://localhost:5173",
  "paymentsMode": "test",
  "production": false,
  "gitSha": "7dab8e8",
  "builtAt": "2026-11-26T09:44:58.881Z"
}
```

Three refusals are built in, because each one is a way to ship the wrong thing:

| Attempt | Result |
| --- | --- |
| `node esbuild.mjs --production --dev` | exits: a minified bundle is never a dev build |
| `package:dev` while `dist/` holds a prod build | exits: `dist/build-info.json` says prod |
| `npm run publish:marketplace*` | runs `verify:flavor` first |

`package:dev` and `package:prod` also delete the previous VSIX and re-read the
stamp out of the finished `.vsix` (`extension/dist/build-info.json`), so a stale
artifact or a broken `.vscodeignore` fails locally instead of on the test machine.

## Pointing a dev build at another host

The dev default (`http://localhost:8787`) is correct when the API runs on the
same machine as the editor. To bake a different host:

```bash
VDEVAI_DEV_CLOUD_BASE_URL=http://10.0.2.2:8787 npm run build:dev
```

On a second machine, `localhost` means **that machine**, so a dev build pointed
at the default will not reach an API running on your workstation. The runtime
override `VDEVAI_CLOUD_BASE_URL` still wins for F5/launch configs; it is not
needed for packaged builds.

## Testing on a second machine

```bash
npm run package:dev   # or package:prod, then copy the artifact
code --user-data-dir /tmp/vdevai-test --extensions-dir /tmp/vdevai-test/ext \
     --install-extension dist/vdevai-<flavor>.vsix
```

Before installing, compare the local `dist/build-info.json` with the copy inside
the artifact (`unzip -p … extension/dist/build-info.json`). The flavor, API URL
and payments mode must match what you asked for; `package:dev`/`package:prod`
already fail when they don't, and the installed file answers "what am I running?"
without launching the editor.

## Visible markers

* **Plan & Usage shows `DEV · TEST PAYMENTS`** in a dev build (prod shows
  nothing).
* The VSIX is named `vdevai-dev.vsix` vs `vdevai-<version>.vsix`.
* `~/.vscode-server/extensions/vdevai.vdevai-*/dist/build-info.json` on any
  machine answers "what am I running?" without launching VS Code.

## OAuth

Localhost redirect URIs belong to the *dev backend*, not the extension. Keep both
the localhost and the production redirect URIs registered in the GitHub and
Google consoles; a dev build pointed at the prod backend will fail the flow, and
that is the correct behaviour — it means the layers disagree.

## Promotion checklist (dev → prod)

1. `npm run build:dev` → VM2 → sign in (GitHub + Google), claim the trial, buy Pro
   with a test card, confirm: plan flips to Pro (≤1 s after refocus or
   **Refresh plan**), 10 trial credits visible, webhook delivered.
2. `npm run diagnose:dodo -- --email <you>` with the *test* key:
   `✓ entitlement chain looks healthy`.
3. Backend: switch env to `dodo_live_*`, register the LIVE endpoint + live signing
   secret, restart, redeploy.
4. `npm run package:prod` (typecheck + lint + stamp verified) → install on a clean
   machine → same smoke test → `diagnose:dodo --payment <live payment>` with a
   live key.
5. `npm run publish:marketplace` (runs `verify:flavor`).
6. Post-publish: `GET /v1/me` says `pro`, Dodo's live webhook log shows `200`.

## What this does not solve

* The backend still decides which Dodo mode is live. A prod build against a
  test-mode backend warns loudly but cannot fix it — that is a server env change.
* There is no `POST /v1/billing/reconcile` yet, so a dropped webhook still needs a
  manual grant or a dashboard resend.
