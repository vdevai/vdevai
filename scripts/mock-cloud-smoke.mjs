#!/usr/bin/env node
/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 *
 * End-to-end free-trial test against scripts/mock-cloud.mjs.
 *
 * Drives the real CloudApi client (device login -> exchange -> claim -> usage)
 * over HTTP, so the client mapping, idempotency and the "credits are actually
 * visible after claiming" contract stay locked. No network, no account, no VPS.
 *
 * Run: npm run test:mock:cloud
 */

import { execFileSync, spawn } from "node:child_process"
import { mkdirSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

const root = new URL("..", import.meta.url).pathname
const outDir = "/tmp/vdevai-contract"
mkdirSync(outDir, { recursive: true })
const PORT = 8790 + Math.floor(Math.random() * 100)
const BASE = `http://127.0.0.1:${PORT}`

let passed = 0
const failures = []
async function check(name, fn) {
	try {
		await fn()
		passed++
		console.log(`  ✓ ${name}`)
	} catch (error) {
		failures.push({ name, error })
		console.log(`  ✗ ${name}\n      ${error instanceof Error ? error.message : String(error)}`)
	}
}
function eq(actual, expected, label = "") {
	if (JSON.stringify(actual) !== JSON.stringify(expected)) {
		throw new Error(`${label} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`)
	}
}
function includes(haystack, needle) {
	if (!String(haystack ?? "").includes(needle)) {
		throw new Error(`expected to contain "${needle}", got: ${String(haystack).slice(0, 240)}`)
	}
}

function bundle(entry, name) {
	const out = join(outDir, `${name}.mjs`)
	execFileSync(
		"npx",
		["esbuild", entry, "--bundle", "--platform=node", "--format=esm", `--outfile=${out}`, "--log-level=error"],
		{ cwd: root, stdio: "inherit" },
	)
	return out
}

async function waitForServer(timeoutMs = 8000) {
	const deadline = Date.now() + timeoutMs
	while (Date.now() < deadline) {
		try {
			const res = await fetch(`${BASE}/__state`)
			if (res.ok) return
		} catch {
			/* not up yet */
		}
		await new Promise((resolve) => setTimeout(resolve, 100))
	}
	throw new Error(`mock cloud did not start on ${BASE}`)
}

const server = spawn(process.execPath, [join(root, "scripts/mock-cloud.mjs"), String(PORT)], {
	env: { ...process.env, MOCK_CLOUD_PORT: String(PORT) },
	stdio: ["ignore", "pipe", "pipe"],
})
server.stdout.on("data", () => {})
server.stderr.on("data", (chunk) => process.stderr.write(chunk))

const cleanup = () => server.kill("SIGTERM")
process.on("exit", cleanup)
process.on("SIGINT", () => {
	cleanup()
	process.exit(130)
})

await waitForServer()
const apiPath = bundle("src/custom/cloud/cloudApi.ts", "cloud-api")
const sdk = await import(pathToFileURL(apiPath).href)
const api = new sdk.CloudApi({ baseUrl: BASE })
const resetMock = () => fetch(`${BASE}/__reset`, { method: "POST" })
const configureMock = (body) =>
	fetch(`${BASE}/__config`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })

/** Device sign-in exactly like CloudAuthManager does it. */
async function signIn() {
	const challenge = await api.startDeviceLogin()
	includes(challenge.userCode, "-", "user code")
	const polled = await api.pollDeviceToken(challenge.deviceCode)
	eq(polled.status, "approved", "device approval")
	const tokens = await api.exchange({
		sessionToken: polled.sessionToken,
		deviceId: "device-from-test",
		deviceName: "smoke-test",
		os: "linux",
	})
	if (!tokens.accessToken) throw new Error("exchange returned no access token")
	return tokens
}

console.log("\nfree-trial flow over HTTP (mock api.vdevai.com)")

await check("signed-in free user starts with an unclaimed trial", async () => {
	const tokens = await signIn()
	const me = await api.getMe(tokens.accessToken)
	eq(me.plan, "free", "plan")
	eq(me.trial?.enabled, true, "trial enabled")
	eq(me.trial?.claimed, false, "trial claimed")
	eq(me.trial?.remainingCredits, 0, "remaining before claim")
	const usage = await api.getUsage(tokens.accessToken)
	eq(usage.trial?.enabled, true, "usage trial enabled")
	eq(usage.trial?.grantedCredits, 0, "granted before claim")
})

await check("claiming grants 10 credits visible in /v1/me and /v1/me/usage", async () => {
	const tokens = await signIn()
	const claim = await api.claimTrial(tokens.accessToken, "device-from-test")
	eq(claim.granted, true, "granted")
	eq(claim.credits, 10, "credits")
	eq(claim.remainingCredits, 10, "claim remaining")

	const me = await api.getMe(tokens.accessToken)
	eq(me.trial?.claimed, true, "claimed after claim")
	eq(me.trial?.grantedCredits, 10, "granted after claim")
	eq(me.trial?.remainingCredits, 10, "remaining after claim")

	const usage = await api.getUsage(tokens.accessToken)
	eq(usage.trial?.claimed, true, "usage claimed")
	eq(usage.trial?.grantedCredits, 10, "usage granted")
	eq(usage.trial?.remainingCredits, 10, "usage remaining")
	eq(usage.trial?.contextCapTokens, 64_000, "trial context cap")
})

await check("claiming twice is idempotent (no double grant)", async () => {
	const tokens = await signIn()
	await api.claimTrial(tokens.accessToken)
	const second = await api.claimTrial(tokens.accessToken)
	eq(second.granted, false, "second grant")
	eq(second.alreadyClaimed, true, "already claimed")
	eq(second.remainingCredits, 10, "remaining stays 10")
	const usage = await api.getUsage(tokens.accessToken)
	eq(usage.trial?.remainingCredits, 10, "usage remaining stays 10")
})

await check("an AI-AUTO request spends a trial credit and the ledger reports it", async () => {
	const tokens = await signIn()
	await api.claimTrial(tokens.accessToken)
	const chat = await fetch(`${BASE}/v1/chat/completions`, {
		method: "POST",
		headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokens.accessToken}` },
		body: JSON.stringify({ model: "vdev-auto", stream: false, messages: [{ role: "user", content: "hi" }] }),
	})
	eq(chat.status, 200, "chat status")
	const body = await chat.json()
	includes(body.choices?.[0]?.message?.content, "local Cloud mock", "chat content")
	const usage = await api.getUsage(tokens.accessToken)
	eq(usage.trial?.remainingCredits, 9, "remaining after one request")
	eq(usage.trial?.usedUsd, 0.003, "used usd")
})

await check("a GitHub account younger than 30 days is refused with a clear reason", async () => {
	await resetMock()
	await configureMock({ githubAgeDays: 10 })
	const tokens = await signIn()
	let error
	try {
		await api.claimTrial(tokens.accessToken)
	} catch (caught) {
		error = caught
	}
	if (!error) throw new Error("claim should have been refused")
	eq(error.code, "github_too_new", "refusal code")
	includes(sdk.describeTrialRefusal(error.code), "30 days", "refusal copy")
	await configureMock({ githubAgeDays: 60 })
})

await check("reset gives the next test a fresh, unclaimed account", async () => {
	await resetMock()
	const tokens = await signIn()
	const me = await api.getMe(tokens.accessToken)
	eq(me.trial?.claimed, false, "claimed after reset")
	eq(me.trial?.remainingCredits, 0, "remaining after reset")
	const claim = await api.claimTrial(tokens.accessToken)
	eq(claim.granted, true, "claim after reset")
	eq(claim.remainingCredits, 10, "10 credits after reset")
})

await check("mapTrial reads snake_case and camelCase ledgers", async () => {
	const snake = sdk.mapTrial({ enabled: true, claimed: true, granted_credits: 10, remaining_credits: 7 })
	eq([snake.grantedCredits, snake.remainingCredits], [10, 7], "snake")
	const camel = sdk.mapTrial({ enabled: true, claimed: true, grantedCredits: 10, remainingCredits: 7 })
	eq([camel.grantedCredits, camel.remainingCredits], [10, 7], "camel")
	const remainingOnly = sdk.mapTrial({ enabled: true, claimed: true, remainingCredits: 3 })
	eq(remainingOnly.remainingCredits, 3, "remaining only")
})

cleanup()

console.log(`\n${passed} passed, ${failures.length} failed`)
if (failures.length > 0) {
	for (const failure of failures) console.error(failure.error)
	process.exit(1)
}
console.log("cloud trial mock tests OK")
