# Local Cloud testing (no VPS, no real account)

The hosted API, the dashboard and the account database live outside this
repository, so *no extension code can create or delete accounts on
`api.vdevai.com`*. What we can do — and should do before every deploy — is run
the whole Cloud client against `scripts/mock-cloud.mjs`, which behaves like the
real API on localhost, including the one-time trial ledger.

## 1. Start the mock

```bash
npm run mock:cloud            # http://127.0.0.1:8790
```

Every process start is a brand-new account (trial unclaimed, 10 credits
available). Useful endpoints:

| Call | Effect |
|---|---|
| `GET  /__state` | current trial ledger (`claimed`, `granted_credits`, `remaining_credits`, …) |
| `POST /__reset` | wipe the account — the next sign-in is a fresh user |
| `POST /__config` | `{"githubAgeDays":10}`, `{"trialEnabled":false}`, `{"credits":25}` |

## 2. Run the extension against it

1. `npm run build:ext:fast && npm run build:webview:fast` (or keep `npm run watch` running).
2. Debug → **VdevAI: Run Extension (local cloud mock)**.
   - starts the `mock-cloud` task,
   - sets `VDEVAI_CLOUD_BASE_URL` / `VDEVAI_APP_URL` to `http://127.0.0.1:8790`,
   - uses `dist/tmp/user-cloud` + `dist/tmp/vdevai-data-cloud`, so your real
     profile and the installed extension are untouched.

Manual alternative: run `npm run mock:cloud` yourself and launch the extension
with those two env vars set.

## 3. What to verify by hand

| Step | Expected |
|---|---|
| Settings → Plan & Usage → *Sign in* | device code `MOCK-1234`, then signed in as `mock.tester@example.com` |
| After sign-in | **Free trial credits: 10 / 10 Credits**, `AI-AUTO only · 64,000 context` |
| Settings → AI Providers, provider = VdevAI Cloud | banner: *Free trial active — 10 VdevAI Credits*, `Open Plan & Usage` (no dead “Use VdevAI Cloud” button) |
| Send a chat message | reply from the mock; trial drops to 9 and the meter moves |
| Click `Claim 10 free credits` twice | second claim is a no-op (`already claimed`) |
| `POST /__reset` → sign out → sign in | fresh unclaimed account, new 10-credit grant |
| `POST /__config {"githubAgeDays":10}` → claim | refusal copy: *GitHub account at least 30 days old* |
| `POST /__config {"trialEnabled":false}` | trial surfaces disappear; BYOK rotation keeps working |

## 4. Automated coverage (regression locks)

| Scenario | Test |
|---|---|
| device login → exchange → claim → usage over HTTP, idempotent claim, credit spend, refusal, reset | `npm run test:mock:cloud` (`scripts/mock-cloud-smoke.mjs`) |
| trial ledger in snake_case **and** camelCase, refusal copy, `/v1/me` + `/v1/me/usage` mapping | `src/custom/cloud/__tests__/cloudApi.test.ts` |
| Plan & Usage shows `10 / 10 Credits`, claim button only when unclaimed, pool-busy copy | `webview-ui/src/components/settings/sections/__tests__/CloudSection.trial.test.tsx` |
| trial-active banner offers `Open Plan & Usage` (never a no-op switch), refusal reason rendered | `webview-ui/src/custom/cloud/__tests__/CloudProviderNotice.test.tsx` |
| refusal reason survives the `/v1/me` refresh (no silent 0 balance) | `src/custom/cloud/__tests__/CloudAuthManager.claimTrial.test.ts` |
| trial numbers shared by every surface, never `0 / 0` | `webview-ui/src/custom/cloud/__tests__/trial.test.ts` |
| Cloud HUD hidden unless Cloud is the selected provider, trial chip | `webview-ui/src/custom/cloud/__tests__/CloudHudBar.test.tsx` |
| provider error classification incl. `expired_api_key` rotation | `npm run test:contract` |

Run everything before pushing:

```bash
npm run test:contract && npm run test:mock:cloud
npm run test:webview
npx tsc --noEmit && (cd webview-ui && npx tsc -b)
```

## 5. Why “10 free credits not granted” happened, and what is client-side

* The claim result was parsed, but a *refusal reason* was thrown away by the next
  successful `/v1/me` refresh, so the UI showed a 0 balance with no explanation.
  Fixed: refused claims are kept and rendered (`describeTrialRefusal`).
* `/v1/me` trial parsing only read snake_case. A camelCase payload rendered as
  `0 / 0 Credits`. Fixed: both shapes are accepted.
* Plan & Usage never rendered the trial ledger at all. Fixed: a dedicated
  **Free trial credits** meter with remaining/granted, usage and claim action.
* The trial-active banner's primary button re-selected the already-selected
  provider, so clicking did nothing. Fixed: it now opens Plan & Usage.

If the real API still refuses a *first* claim (GitHub account younger than 30
days, no linked GitHub, velocity limits, or an account that already claimed),
the extension now shows the reason instead of a silent 0. Clearing accounts is a
server-side operation; use `/__reset` locally, or delete the user row on the
deployment — the client cannot do it.

## Related

Real Dodo payments that never flip the plan are a different failure class (the
mock never touches Dodo). See
[`dodo-billing-troubleshooting.md`](./dodo-billing-troubleshooting.md) and
`npm run diagnose:dodo`.

