#!/usr/bin/env node
/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 *
 * End-to-end pool test against the local mock provider (scripts/mock-provider.mjs).
 * Exercises the real save-&-test ladder over HTTP: SSE tool calls, 429/503/413/
 * 402/403/401, watchdog timeout and malformed streams. No keys, no network.
 *
 * Run: npm run test:mock
 */

import { execFileSync, spawn } from "node:child_process"
import { mkdirSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

const root = new URL("..", import.meta.url).pathname
const outDir = "/tmp/vdevai-contract"
mkdirSync(outDir, { recursive: true })
// Pick a port that is actually free: developers often leave `npm run mock:serve`
// running on the default 8811.
const PORT = 8900 + Math.floor(Math.random() * 90)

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
		[
			"esbuild",
			entry,
			"--bundle",
			"--platform=node",
			"--format=esm",
			"--alias:@=./src",
			`--outfile=${out}`,
			"--log-level=error",
		],
		{ cwd: root, stdio: "inherit" },
	)
	return out
}

const keyTestPath = bundle("src/custom/pool/providerKeyTest.ts", "provider-key-test")
const classifyPath = bundle("src/custom/pool/error-classify.ts", "error-classify")

process.env.VDEVAI_BASE_OVERRIDES = JSON.stringify({
	groq: `http://127.0.0.1:${PORT}/v1`,
	openrouter: `http://127.0.0.1:${PORT}/v1`,
	deepseek: `http://127.0.0.1:${PORT}/v1`,
})
process.env.VDEVAI_KEYTEST_TIMEOUT_MS = "1500"

const keyTest = await import(pathToFileURL(keyTestPath).href)
const classify = await import(pathToFileURL(classifyPath).href)

const server = spawn(process.execPath, [join(root, "scripts/mock-provider.mjs"), String(PORT)], {
	stdio: ["ignore", "pipe", "inherit"],
})
await new Promise((resolve, reject) => {
	const timer = setTimeout(() => reject(new Error("mock server did not start")), 5000)
	server.stdout.on("data", (buf) => {
		if (String(buf).includes("listening")) {
			clearTimeout(timer)
			resolve()
		}
	})
	server.on("exit", (code) => reject(new Error(`mock server exited early (${code})`)))
})

/** Provider-shaped key (passes the prefix guard); the scenario rides in the header. */
const scenarioKey = (provider) =>
	provider === "groq"
		? `gsk_${"a".repeat(40)}`
		: provider === "openrouter"
			? `sk-or-v1-${"a".repeat(64)}`
			: `sk-${"a".repeat(40)}`

async function testScenario(provider, scenario) {
	const key = scenarioKey(provider)
	const original = globalThis.fetch
	globalThis.fetch = (url, init) =>
		original(url, { ...init, headers: { ...(init?.headers ?? {}), Authorization: `Bearer mock-${scenario}` } })
	try {
		return await keyTest.testProviderKey(key, provider)
	} finally {
		globalThis.fetch = original
	}
}

console.log("\nmock provider e2e (real ladder over HTTP)")

await check("mock-ok streams tool_calls -> accepted, agent-ready", async () => {
	const r = await testScenario("groq", "ok")
	eq(r.ok, true)
	eq(r.toolSupport, true)
	includes(r.message, "supports tool calls")
})

await check("mock-429 -> key accepted (rate limit is not a bad key)", async () => {
	const r = await testScenario("groq", "429")
	eq(r.ok, true)
	eq(r.toolSupport, false)
	includes(r.message.toLowerCase(), "temporarily")
})

await check("mock-503 -> key accepted, model busy", async () => {
	const r = await testScenario("groq", "503")
	eq(r.ok, true)
	eq(r.toolSupport, false)
})

await check("mock-413 -> accepted; classifier calls it budget-too-large", async () => {
	const r = await testScenario("groq", "413")
	eq(r.ok, true)
	eq(classify.classifyProviderError({ status: 413, message: r.message }), "budget-too-large")
})

await check("mock-401 -> rejected with the provider wording", async () => {
	const r = await testScenario("groq", "401")
	eq(r.ok, false)
	includes(r.message, "401")
	if (!/api key|auth/i.test(r.message)) throw new Error(`expected auth wording, got: ${r.message}`)
})

await check("mock-403 key limit on OpenRouter -> falls back to :free model", async () => {
	const r = await testScenario("openrouter", "403")
	eq(r.ok, true)
	includes(r.model, ":free")
	includes(r.message, "supports tool calls")
})

await check("mock-402 without free models -> rejected with 402", async () => {
	const r = await testScenario("deepseek", "402")
	eq(r.ok, false)
	includes(r.message, "402")
})

await check("mock-silent -> watchdog timeout, no hang", async () => {
	const started = Date.now()
	const r = await testScenario("groq", "silent")
	const seconds = (Date.now() - started) / 1000
	eq(r.ok, false)
	includes(r.message.toLowerCase(), "timed out")
	if (seconds > 12) throw new Error(`took ${seconds}s, expected the timeout path to abort quickly`)
})

await check("mock-badjson -> no tool call, key still accepted", async () => {
	const r = await testScenario("groq", "badjson")
	eq(r.ok, true)
	eq(r.toolSupport, false)
})

server.kill()
console.log(`\n${passed} passed, ${failures.length} failed`)
if (failures.length) {
	for (const f of failures) console.error(`- ${f.name}: ${f.error?.message ?? f.error}`)
	process.exit(1)
}
console.log("mock e2e OK")
