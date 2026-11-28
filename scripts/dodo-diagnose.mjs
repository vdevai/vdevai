#!/usr/bin/env node
/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 *
 * Billing entitlement triage for "I paid but the plan is still Free".
 *
 * Answers, with evidence pulled straight from Dodo:
 *   1. Does the payment exist, and in which mode (test or live)?
 *   2. Is it attached to a subscription, and is that subscription active?
 *   3. Which account does it point at (payment/subscription metadata)?
 *   4. Does the product price match the plan price the API advertises?
 *   5. Are the webhook endpoints healthy, or are they expired tunnels?
 *   6. Can each endpoint URL actually be reached right now?
 *
 * Read-only unless you ask for a change:
 *   --fix-webhook-url <url>  repoint enabled-but-unreachable endpoints at <url>
 *   --retire-dead            disable enabled endpoints that are unreachable
 *
 * Run:
 *   DODO_API_KEY=dodo_test_... npm run diagnose:dodo -- --payment pay_xxx
 *   DODO_API_KEY=dodo_test_... npm run diagnose:dodo -- --email me@example.com
 *   DODO_API_KEY=dodo_test_... npm run diagnose:dodo -- --email me@example.com --json
 *
 * Exit codes: 0 healthy, 1 problem found, 2 usage/config error.
 */

const args = parseArgs(process.argv.slice(2))

function parseArgs(argv) {
	const out = { _: [] }
	for (let i = 0; i < argv.length; i++) {
		const token = argv[i]
		if (!token.startsWith("--")) {
			out._.push(token)
			continue
		}
		const key = token.slice(2)
		const next = argv[i + 1]
		if (next === undefined || next.startsWith("--")) {
			out[key] = true
			continue
		}
		out[key] = next
		i++
	}
	return out
}

const KEY = process.env.DODO_API_KEY ?? process.env.DODO_PAYMENTS_API_KEY ?? ""
const JSON_OUT = Boolean(args.json)
// Human-readable output is suppressed in --json mode so stdout stays parseable.
const log = JSON_OUT ? () => {} : (...parts) => console.log(...parts)
const FIX_URL = typeof args["fix-webhook-url"] === "string" ? args["fix-webhook-url"] : null
const RETIRE_DEAD = Boolean(args["retire-dead"])
const PLAN_CATALOG_URL = process.env.VDEVAI_CLOUD_BASE_URL
	? `${process.env.VDEVAI_CLOUD_BASE_URL.replace(/\/$/, "")}/v1/plans`
	: "https://api.vdevai.com/v1/plans"
const PROBE_TIMEOUT_MS = 10_000
const EPHEMERAL_HOST =
	/(trycloudflare\.com|ngrok(-free)?\.(io|app)|localtunnel\.me|lhr\.life|serveo\.net|localhost|127\.0\.0\.1|0\.0\.0\.0)/i

if (!KEY) {
	console.error("Missing DODO_API_KEY (or DODO_PAYMENTS_API_KEY).")
	console.error("Usage: DODO_API_KEY=dodo_test_... npm run diagnose:dodo -- --payment pay_xxx")
	process.exit(2)
}

// A test key can only read test data and vice versa; the API rejects the wrong
// pair with "This API key is a test mode key", which is itself a useful signal.
const MODE = KEY.startsWith("dodo_test_") ? "test" : KEY.startsWith("dodo_live_") ? "live" : "unknown"
const BASE = MODE === "live" ? "https://live.dodopayments.com" : "https://test.dodopayments.com"

const findings = []

function record(status, message) {
	findings.push({ status, message })
}

async function api(path, init = {}) {
	const res = await fetch(`${BASE}${path}`, {
		...init,
		headers: {
			Authorization: `Bearer ${KEY}`,
			"Content-Type": "application/json",
			...(init.headers ?? {}),
		},
		signal: AbortSignal.timeout(25_000),
	})
	const text = await res.text()
	let body
	try {
		body = text ? JSON.parse(text) : null
	} catch {
		body = { raw: text.slice(0, 400) }
	}
	if (!res.ok) {
		const err = new Error(`${init.method ?? "GET"} ${path} -> HTTP ${res.status}: ${JSON.stringify(body).slice(0, 300)}`)
		err.status = res.status
		err.body = body
		throw err
	}
	return body
}

async function listAll(path) {
	const items = []
	const sep = path.includes("?") ? "&" : "?"
	for (let page = 0; page < 20; page++) {
		const body = await api(`${path}${sep}page_size=100&page_number=${page}`)
		const batch = body?.data ?? body?.items ?? []
		items.push(...batch)
		if (body?.done !== false && batch.length < 100) break
		if (body?.done === true) break
	}
	return items
}

/*
 * Distinguishes "endpoint is down" from "endpoint answers with an error code".
 * A live server returning 401/405 is healthy enough for delivery purposes; a
 * DNS failure or connection refusal means every event sent there is lost.
 */
async function probeUrl(url) {
	const started = Date.now()
	try {
		const res = await fetch(url, {
			method: "GET",
			redirect: "manual",
			signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
		})
		return {
			ok: true,
			status: res.status,
			ms: Date.now() - started,
			note: res.status === 404 ? "reachable (404 on GET is fine for a POST-only route)" : "reachable",
		}
	} catch (error) {
		return {
			ok: false,
			status: null,
			ms: Date.now() - started,
			note: error?.cause?.code ?? error?.name ?? "unreachable",
		}
	}
}

function isEphemeral(url) {
	try {
		const host = new URL(url).hostname
		return EPHEMERAL_HOST.test(host)
	} catch {
		return true
	}
}

async function inspect(payments) {
	const subscriptions = new Map()
	const products = new Map()
	const missingProducts = new Set()
	for (const payment of payments) {
		const subId = payment.subscription_id
		if (!subId || subscriptions.has(subId)) continue
		let sub
		try {
			sub = await api(`/subscriptions/${encodeURIComponent(subId)}`)
		} catch (error) {
			record("fail", `Could not read subscription ${subId}: ${error.message}`)
			continue
		}
		subscriptions.set(subId, sub)
		const productId = sub.product_id
		if (!productId || products.has(productId) || missingProducts.has(productId)) continue
		try {
			products.set(productId, await api(`/products/${encodeURIComponent(productId)}`))
		} catch {
			missingProducts.add(productId)
			record(
				"warn",
				`Product ${productId} no longer exists (deleted or replaced) - historical subscriptions keep pointing at it`,
			)
		}
	}

	for (const payment of payments) {
		const metadata = payment.metadata ?? {}
		if (payment.status !== "succeeded") {
			record("fail", `Payment ${payment.payment_id} is "${payment.status}", not succeeded`)
		}
		if (!metadata.account_id && !payment.subscription_id) {
			record("fail", `Payment ${payment.payment_id} has no metadata.account_id - nothing to grant against`)
		}
	}

	return { subscriptions: [...subscriptions.values()], products: [...products.values()] }
}

/*
 * Only the newest payment per account decides current entitlement. Older
 * cancelled or replaced subscriptions are history, not defects - flagging them
 * buries the one problem that matters.
 */
function evaluateAccounts(payments, subscriptions) {
	const newest = new Map()
	for (const payment of payments) {
		const account = payment.metadata?.account_id
		if (!account) continue
		const current = newest.get(account)
		if (!current || String(payment.created_at) > String(current.created_at)) newest.set(account, payment)
	}

	const rows = []
	for (const [account, payment] of newest) {
		const active = subscriptions.filter((sub) => sub.metadata?.account_id === account && sub.status === "active")
		const own = subscriptions.find((sub) => sub.subscription_id === payment.subscription_id)
		rows.push({
			account,
			plan: payment.metadata?.plan ?? null,
			newestPaymentId: payment.payment_id,
			newestSubscriptionId: payment.subscription_id ?? null,
			newestSubscriptionStatus: own?.status ?? null,
			activeSubscriptionIds: active.map((sub) => sub.subscription_id),
		})

		if (payment.status === "succeeded" && !active.length) {
			record(
				"fail",
				`Account ${account} has no active subscription (newest payment ${payment.payment_id}) - the entitlement event was never applied`,
			)
		}
		if (active.length > 1) {
			record(
				"warn",
				`Account ${account} has ${active.length} active subscriptions (${active.map((sub) => sub.subscription_id).join(", ")}) - cancel the extra ones`,
			)
		}
		for (const sub of active) {
			if (!sub.metadata?.account_id) record("fail", `Subscription ${sub.subscription_id} cannot be linked to an account`)
		}
	}
	return rows
}

async function loadPlanCatalog() {
	try {
		const res = await fetch(PLAN_CATALOG_URL, { signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) })
		if (!res.ok) return null
		return await res.json()
	} catch {
		return null
	}
}

function comparePlanPrice(products, catalog) {
	if (!catalog?.plans?.length) return null
	const byId = new Map(catalog.plans.map((plan) => [plan.id, plan]))
	const rows = []
	for (const product of products) {
		const amount = product.price?.price
		const interval = product.price?.payment_frequency_interval
		if (typeof amount !== "number") continue
		const plan = catalog.plans.find((candidate) => Math.round(Number(candidate.priceUsd) * 100) === amount)
		rows.push({
			productId: product.product_id,
			productName: product.name,
			amountMinor: amount,
			currency: product.price?.currency ?? catalog.currency,
			interval,
			matchedPlanId: plan?.id ?? null,
			matchedPlanLabel: plan?.label ?? null,
		})
		if (!plan) {
			record("warn", `Product "${product.name}" at ${amount} does not match any plan price in ${PLAN_CATALOG_URL}`)
		} else if (product.metadata?.plan && product.metadata.plan !== plan.id) {
			record(
				"fail",
				`Product "${product.name}" metadata.plan="${product.metadata.plan}" but price matches plan "${plan.id}"`,
			)
		}
	}
	for (const row of rows) {
		if (row.matchedPlanId && !byId.has(row.matchedPlanId)) {
			record("warn", `Plan "${row.matchedPlanId}" came from the price match but is absent from the catalog`)
		}
	}
	return rows
}

async function inspectEndpoints() {
	const endpoints = await listAll("/webhooks")
	const rows = []
	for (const endpoint of endpoints) {
		const ephemeral = isEphemeral(endpoint.url)
		const probe = endpoint.disabled ? { ok: false, status: null, ms: 0, note: "disabled" } : await probeUrl(endpoint.url)
		rows.push({
			id: endpoint.id,
			description: endpoint.description,
			url: endpoint.url,
			disabled: Boolean(endpoint.disabled),
			filterTypes: endpoint.filter_types,
			ephemeral,
			reachable: probe.ok,
			httpStatus: probe.status,
			latencyMs: probe.ms,
			note: probe.note,
		})
		if (endpoint.disabled) continue
		if (!probe.ok) {
			record("fail", `Enabled webhook ${endpoint.id} is unreachable (${probe.note}) - every event sent there is lost`)
		} else if (ephemeral) {
			record("warn", `Webhook ${endpoint.id} points at an ephemeral tunnel (${new URL(endpoint.url).hostname})`)
		}
	}
	if (rows.length && !rows.some((row) => !row.disabled)) {
		record("fail", "No enabled webhook endpoint - Dodo has nowhere to deliver entitlement events")
	}
	return rows
}

async function applyFixes(endpoints) {
	const actions = []
	for (const endpoint of endpoints) {
		if (endpoint.disabled) continue
		const dead = !endpoint.reachable || endpoint.ephemeral
		if (!dead) continue
		try {
			if (FIX_URL) {
				await api(`/webhooks/${encodeURIComponent(endpoint.id)}`, {
					method: "PATCH",
					body: JSON.stringify({ url: FIX_URL }),
				})
				actions.push({ endpointId: endpoint.id, action: "repoint", url: FIX_URL })
				continue
			}
			if (RETIRE_DEAD) {
				await api(`/webhooks/${encodeURIComponent(endpoint.id)}`, {
					method: "PATCH",
					body: JSON.stringify({ disabled: true }),
				})
				actions.push({ endpointId: endpoint.id, action: "disable" })
			}
		} catch (error) {
			record("fail", `Could not update webhook ${endpoint.id}: ${error.message}`)
		}
	}
	return actions
}

async function findPayments() {
	if (typeof args.payment === "string") {
		return [await api(`/payments/${encodeURIComponent(args.payment)}`)]
	}
	if (typeof args.subscription === "string") {
		return await listAll(`/payments?subscription_id=${encodeURIComponent(args.subscription)}`)
	}
	if (typeof args.email === "string") {
		const customers = await listAll("/customers")
		const matches = customers.filter((c) => String(c.email ?? "").toLowerCase() === String(args.email).toLowerCase())
		if (!matches.length) {
			record("fail", `No Dodo customer with email ${args.email} in ${MODE} mode`)
			return []
		}
		const payments = []
		for (const customer of matches) {
			payments.push(...(await listAll(`/payments?customer_id=${encodeURIComponent(customer.customer_id)}`)))
		}
		return payments.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
	}
	return []
}

function money(minor) {
	if (typeof minor !== "number") return "?"
	return (minor / 100).toFixed(2)
}

function shortId(value) {
	return typeof value === "string" && value.length > 18 ? `${value.slice(0, 18)}...` : value
}

function printHeader() {
	log("Dodo entitlement triage")
	log(`  mode : ${MODE}${MODE === "unknown" ? " (key has no dodo_test_/dodo_live_ prefix)" : ""}`)
	log(`  api  : ${BASE}`)
	log(`  key  : ${KEY.slice(0, 10)}...${KEY.slice(-4)}`)
}

function printFindings() {
	if (!findings.length) {
		log("\nFindings\n  ✓ no problems detected")
		return
	}
	log("\nFindings")
	for (const finding of findings) {
		log(`  ${finding.status === "fail" ? "✗" : "•"} ${finding.message}`)
	}
}

function printNextSteps(accounts, endpoints) {
	const steps = []
	const dead = endpoints.filter((endpoint) => !endpoint.disabled && (!endpoint.reachable || endpoint.ephemeral))
	if (dead.length) {
		steps.push(
			"Repoint the dead endpoint(s): DODO_API_KEY=... npm run diagnose:dodo -- --payment <id> --fix-webhook-url https://api.vdevai.com/v1/billing/webhook",
		)
		steps.push("Or in the dashboard: Developers -> Webhooks -> edit the URL, and delete expired tunnels.")
	}
	if (MODE === "test") {
		steps.push(
			"This key is TEST mode: checkouts create test payments (no money moves). A dodo_live_ key, live webhook secret and a live-mode endpoint are required to take real money.",
		)
	}
	for (const account of accounts) {
		const target = account.activeSubscriptionIds[0] ?? account.newestSubscriptionId
		if (!target) continue
		steps.push(
			`Re-deliver the missed event: dashboard -> Webhooks -> endpoint -> Events -> Resend "subscription.active" for ${target}.`,
		)
		steps.push(
			`If delivery keeps failing, grant manually: plan="pro", subscription="${target}" for account ${account.account}.`,
		)
		if (account.activeSubscriptionIds.length > 1) {
			steps.push(
				`Cancel the duplicate subscription(s) for ${account.account}: ${account.activeSubscriptionIds.join(", ")}.`,
			)
		}
	}
	steps.push("api.vdevai.com has no POST /v1/billing/reconcile route yet - add one so stuck payments self-heal.")
	log("\nNext steps")
	steps.forEach((step, index) => log(`  ${index + 1}. ${step}`))
}

async function main() {
	const payments = await findPayments()
	if (!payments.length) {
		record("fail", "No payments found - check the id/email, and whether it lives in the other mode")
	}

	printHeader()
	log("\nPayments")
	for (const payment of payments) {
		const metadata = payment.metadata ?? {}
		const glyph = payment.status === "succeeded" ? "✓" : "✗"
		log(
			`  ${glyph} ${payment.payment_id}  ${payment.status}  ${money(payment.total_amount)} ${payment.currency}  ${payment.created_at}`,
		)
		log(
			`      customer=${payment.customer?.email ?? "?"}  sub=${payment.subscription_id ?? "none"}  plan=${metadata.plan ?? "-"}  account=${shortId(metadata.account_id) ?? "-"}`,
		)
		if (typeof payment.payment_link === "string" && payment.payment_link.includes("test.checkout.")) {
			record("warn", `Payment ${payment.payment_id} came from a TEST checkout link - no money moved`)
		}
	}

	const { subscriptions, products } = await inspect(payments)
	const accounts = evaluateAccounts(payments, subscriptions)
	if (accounts.length) {
		log("\nAccounts")
		for (const account of accounts) {
			const linked = account.newestSubscriptionStatus === "active" || account.activeSubscriptionIds.length > 0
			log(
				`  ${linked ? "✓" : "✗"} ${account.account}  plan=${account.plan ?? "-"}  newest=${account.newestPaymentId}  sub=${account.newestSubscriptionId ?? "none"} (${account.newestSubscriptionStatus ?? "none"})  active=${account.activeSubscriptionIds.length}`,
			)
		}
	}
	if (subscriptions.length) {
		log("\nSubscriptions")
		for (const sub of subscriptions) {
			log(
				`  ${sub.status === "active" ? "✓" : "✗"} ${sub.subscription_id}  ${sub.status}  ${sub.product_id}  ${money(sub.recurring_pre_tax_amount)} ${sub.currency} / ${sub.payment_frequency_interval}  next=${sub.next_billing_date ?? "-"}`,
			)
			log(`      account=${shortId(sub.metadata?.account_id) ?? "-"}  plan=${sub.metadata?.plan ?? "-"}`)
		}
	}

	const catalog = await loadPlanCatalog()
	const planMapping = comparePlanPrice(products, catalog)
	if (planMapping?.length) {
		log(`\nPlan mapping (vs ${PLAN_CATALOG_URL})`)
		for (const row of planMapping) {
			const glyph = row.matchedPlanId ? "✓" : "✗"
			log(
				`  ${glyph} product "${row.productName}" ${money(row.amountMinor)} ${row.currency} / ${row.interval ?? "?"} -> plan ${row.matchedPlanId ?? "NO MATCH"}`,
			)
		}
	}

	const endpoints = await inspectEndpoints()
	const actions = await applyFixes(endpoints)

	if (JSON_OUT) {
		console.log(
			JSON.stringify(
				{
					mode: MODE,
					base: BASE,
					payments,
					accounts,
					subscriptions,
					products,
					planMapping,
					endpoints,
					actions,
					findings,
				},
				null,
				2,
			),
		)
		const blocking = findings.filter((finding) => finding.status === "fail").length
		return blocking ? 1 : 0
	}

	log("\nWebhook endpoints")
	if (!endpoints.length) log("  (none configured)")
	for (const endpoint of endpoints) {
		const state = endpoint.disabled
			? "DISABLED"
			: endpoint.reachable
				? `HTTP ${endpoint.httpStatus}${endpoint.httpStatus === 404 ? " (POST-only route, reachable)" : ""} in ${endpoint.latencyMs}ms`
				: `UNREACHABLE (${endpoint.note})`
		const glyph = endpoint.disabled ? "•" : endpoint.reachable && !endpoint.ephemeral ? "✓" : "✗"
		log(`  ${glyph} ${endpoint.id}  ${state}`)
		log(`      ${endpoint.url}${endpoint.ephemeral ? "   <- ephemeral tunnel" : ""}`)
		log(
			`      ${endpoint.description ?? ""}  filters=${endpoint.filterTypes ? endpoint.filterTypes.join(",") : "all events"}`,
		)
	}
	if (actions.length) {
		log("\nActions applied")
		for (const action of actions) log(`  -> ${action.action} ${action.endpointId} ${action.url ?? ""}`)
	}

	printFindings()
	printNextSteps(accounts, endpoints)

	const blocking = findings.filter((finding) => finding.status === "fail").length
	log(`\n${blocking ? "✗" : "✓"} ${blocking ? `${blocking} blocking problem(s)` : "entitlement chain looks healthy"}`)
	return blocking ? 1 : 0
}

main()
	.then((code) => process.exit(code))
	.catch((error) => {
		console.error(`\n✗ ${error.message}`)
		if (
			error.status === 401 &&
			String(JSON.stringify(error.body ?? {}))
				.toLowerCase()
				.includes("test mode key")
		) {
			console.error("  That is a test-mode key; it cannot read live data. Use a dodo_live_ key for production triage.")
		}
		process.exit(1)
	})
