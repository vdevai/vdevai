# Dodo billing: "I paid but the plan is still Free"

The entitlement chain has four links. Any one of them breaking shows up the same
way — money taken, `plan: free` in the app:

```
checkout metadata.account_id  ->  signed webhook to a stable URL  ->  server grant  ->  GET /v1/me
```

The extension can only control the last link (and it now does: `Refresh plan`
plus a window-focus refresh). Everything upstream is server/dashboard config,
which is why "retry the payment" never helps.

## 1. Triage in one command

```bash
# by payment id
DODO_API_KEY=dodo_live_... npm run diagnose:dodo -- --payment pay_xxxxxxxx

# or by the customer email that paid
DODO_API_KEY=dodo_test_... npm run diagnose:dodo -- --email you@example.com

# machine-readable, for CI or a support bot
DODO_API_KEY=... npm run diagnose:dodo -- --payment pay_xxxxxxxx --json
```

The script is read-only and prints, with evidence:

| Check | Why it matters |
| --- | --- |
| Payment status/amount/link | `test.checkout.*` means the checkout ran in test mode and no money moved |
| Subscription status + period | `active` is the only status that should grant a plan |
| `metadata.account_id` / `metadata.plan` | without `account_id` the handler has nothing to grant against |
| Product price vs `GET /v1/plans` | catches a deleted/replaced product or a price that no longer maps to a plan |
| Webhook endpoints: reachable? | a dead URL loses **every** event, silently |
| Ephemeral tunnel detection | `trycloudflare.com`, `ngrok`, `localhost`, … cannot be a production endpoint |

Exit codes: `0` healthy, `1` blocking problem, `2` usage/config error.

Two opt-in flags change config (off by default):

```bash
# repoint every enabled-but-unreachable endpoint at a stable URL
... --fix-webhook-url https://api.vdevai.com/v1/billing/webhook

# disable enabled endpoints that are unreachable
... --retire-dead
```

The key selects the environment: `dodo_test_*` -> `test.dodopayments.com`,
`dodo_live_*` -> `live.dodopayments.com`. A test key cannot see live data — the
API answers `This API key is a test mode key`, and the script says so.

## 2. The failure that actually happened (2026-11-26)

```
payment  pay_0Nsm2CLqiNm5OHD3zAW38   succeeded   907.36 INR   2026-11-26T08:55:24Z
         metadata {account_id: uExyXFtqKj6aDKZPcBszx0cyTLLlD8pT, plan: pro}
         subscription sub_0Nsm2CODGB8cBSmctH8jg  ->  active   $7.99 / Month
         payment_link https://test.checkout.dodopayments.com/...   <- test mode
```

The payment, the subscription and the linkage metadata were all correct. The
webhook was not:

```
ep_3MI1Ta9KHSWscxmRiohkHIWETMd  https://similar-...trycloudflare.com/v1/billing/webhook   NXDOMAIN
ep_3MGUM34DAQ5mhzDEjswVtuOqqsO  https://capture-...trycloudflare.com/v1/billing/webhook   NXDOMAIN
```

Both endpoints were `cloudflared` quick tunnels created on 2026-11-18. Quick
tunnels get a new random hostname every restart and die with the process, so by
the 26th every delivery attempt failed at DNS. There was no `api.vdevai.com`
endpoint registered at all.

`https://api.vdevai.com/v1/billing/webhook` was alive the whole time — it
rejects unsigned traffic with `INVALID_WEBHOOK_SIGNATURE` ("Webhook timestamp is
missing or stale"), i.e. it implements Standard Webhooks verification correctly.

Fix applied: repointed `ep_3MI1...` to `https://api.vdevai.com/v1/billing/webhook`
and disabled the expired tunnel endpoint. What still needs a human: **resend the
missed event** (dashboard -> Webhooks -> endpoint -> Events -> Resend
`subscription.active`), or grant the plan directly.

Two things the same run exposed:

* Two `active` Pro subscriptions on one account — checkout lets an account
  subscribe twice instead of reusing/updating the existing subscription.
  *(Fixed 2026-12-04: `POST /v1/billing/checkout` now returns
  `409 ALREADY_SUBSCRIBED` when an active subscription exists.)*
* Older payments carry `metadata.plan: "max"`, which does not exist in
  `GET /v1/plans` (only `free` and `pro`). A handler that trusts
  `metadata.plan` blindly would try to grant a nonexistent plan.

## 3. Server-side requirements (the part this repo cannot fix)

1. **Register the endpoint once per mode.** `https://api.vdevai.com/v1/billing/webhook`
   in *both* test and live mode, each with its own signing secret. Never tunnels,
   never a laptop, never a preview URL.
2. **Verify the signature with the mode's secret** and log a distinguishable
   reason: missing header vs bad signature vs stale timestamp. A 400 with
   `INVALID_WEBHOOK_SIGNATURE` is debuggable; a generic 500 is not.
3. **Idempotency on `webhook-id`.** Dodo retries; a replay must not double-grant
   credits or create a second subscription row.
4. **Handle the lifecycle, not just one event:**

   | Event | Action |
   | --- | --- |
   | `subscription.active` | grant plan + period credits |
   | `subscription.renewed` | extend period, re-grant credits |
   | `subscription.updated` / `plan_changed` | re-derive plan from product |
   | `subscription.on_hold` / `past_due` | keep access, stop new grants, warn |
   | `subscription.cancelled` / `expired` / `failed` | downgrade at period end |
   | `payment.succeeded` | receipts / one-time add-on credits |
   | `payment.failed` / `.cancelled` | record the attempt (no credits) so the UI can say why |

   Every `payment.*` event is stored in `payments` with `kind`
   (`subscription` / `plan_change` / `topup`), `pack_usd` and `credits`, taken
   from the metadata (falling back to the product id). That row — not the
   redirect — is what `GET /v1/billing/topup/latest` reports to the dashboard.

5. **Derive the plan server-side.** Match `product_id` against an allowlist
   before trusting `metadata.plan`, and reject/ignore unknown ids instead of
   writing junk into the plan column. Re-check on every event — product prices
   and ids change (see the `max` / `$19.99` / `$9.99` history above).
6. **Require `metadata.account_id` at checkout** and fail the session creation
   if it is missing, rather than discovering the gap after payment.
7. **Add a reconcile path.** There is currently no `POST /v1/billing/reconcile`
   (404), so a single dropped webhook leaves an account permanently unpaid.
   `reconcile(account)` should re-read the customer's subscriptions from Dodo,
   re-derive the plan from product ids, and persist it. Run it from
   `GET /v1/me` when `plan === "free" && subscription_id != null`, and expose it
   for support.
8. **Never grant from the success redirect.** Only the verified webhook (or a
   server-side reconcile) may write entitlements; the browser return URL is
   attacker-controlled.

## 4. Client behaviour this repo owns

* `CloudAuthManager.refreshIfStale()` throttles to one `/v1/me` per 20 s, and
  `vscode.window.onDidChangeWindowState` re-reads on focus — so a webhook that
  lands while the editor is in the background flips the plan within ~1 s of the
  user looking at it.
* Plan & Usage has a manual **Refresh plan** button, plus a sync hint for Free
  accounts that bought something.
* Add-on checkout returns to `/usage?topup=success` for *every* outcome (Dodo
  uses one return URL), so the dashboard never claims credits from that URL.
  It shows "Confirming your payment", polls
  `GET /v1/billing/topup/latest` for ~40 s and then renders the webhook truth:
  "N AI credits added", "Payment didn't go through — nothing was charged", or
  "Still confirming" when the provider has not reported back yet.
* The dashboard staying on Free is therefore *not* a client cache artifact: it
  reads the same `/v1/me` the extension does. When the dashboard and the
  extension agree, the server state is wrong, not the client.

## 5. Test mode vs live mode

`dodo_test_*` and `dodo_live_*` keys are separate worlds: separate products,
separate webhooks, separate payment ids, no shared data. Consequences:

* A site configured with a test key takes **simulated** payments — the customer
  sees a receipt, no money moves, and `payment_link` points at
  `test.checkout.dodopayments.com`.
* A test-mode webhook pointed at production will grant real entitlements to test
  payments. That is fine for a staging account, but the reverse (a live payment
  hitting a test-mode handler) is impossible — so "it worked in test and not in
  live" almost always means the live endpoint/secret was never registered.
* Before shipping paid plans: confirm the server env holds `dodo_live_*`, the
  live webhook secret, and that the live-mode endpoint exists — then run
  `npm run diagnose:dodo -- --email <real buyer>` with a live key and expect
  `✓ entitlement chain looks healthy`.

## 6. Live merchant activation block (2026-11-29) — resolved

Production currently has `DODO_PAYMENTS_ENVIRONMENT=live_mode`, the live API
key, all six live product ids and a live webhook at
`https://api.vdevai.com/v1/billing/webhook`. Product retrieval, the API health
check and the public plan catalog all pass.

Creating a live checkout still fails with:

```text
403 MERCHANT_NOT_LIVE
Live payments not enabled for merchant
```

This is a Dodo account-state block, not a code or secret problem. A live API key
can read products and create webhooks before the merchant is approved, but it
cannot create a checkout until Dodo activates live payments.

Remediation, in the Dodo dashboard:

1. Complete the account-type and product-information forms.
2. Publish a website that matches the product, pricing and delivery information
   (the site already has pricing, terms, privacy, refund and contact pages).
3. Complete identity/KYC verification and, for a registered entity, KYB.
4. Add payout details and complete compliance review.

Activation usually takes 1–3 business days. After approval, rerun the live Pro
checkout and a `payment.succeeded`/`subscription.active` webhook test. Do not put
production back into test mode: test payments can grant entitlements in a live
database. The current production state is therefore **live mode, checkout
blocked pending Dodo approval**.

> **Resolved (2026-12-04).** Dodo approved the account and live checkout now
> creates `checkout.dodopayments.com` sessions. The API additionally maps this
> failure to `503 BILLING_MERCHANT_NOT_LIVE` with the provider code in
> `details.providerCode`, so a future account-state block is diagnosable from the
> response and the server log instead of a generic 502.

## 7. Related

* [`dev-vs-prod-builds.md`](./dev-vs-prod-builds.md) — how the dev/prod artifacts
  are separated, and why a prod build now warns when it gets a test-mode checkout.
* `docs/local-cloud-testing.md` — the local mock (no Dodo, no network) used to
  test trial/credits/HUD states.
* `scripts/dodo-diagnose.mjs` — the triage tool described above.

