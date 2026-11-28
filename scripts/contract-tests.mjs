#!/usr/bin/env node
/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 *
 * Provider contract tests: replays the real bodies captured from live providers
 * (fixtures/providers/*) against the actual pool modules, so decisions like
 * "rotate", "shrink", "show budget card" or "key invalid" are locked down
 * without needing a key for every provider.
 *
 * Run: npm run test:contract
 */

import { execFileSync } from "node:child_process"
import { mkdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

const root = new URL("..", import.meta.url).pathname
const outDir = "/tmp/vdevai-contract"
mkdirSync(outDir, { recursive: true })

let passed = 0
const failures = []

async function check(name, fn) {
	try {
		const result = await fn()
		if (result === false) throw new Error("returned false")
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
		throw new Error(`expected to contain "${needle}", got: ${String(haystack).slice(0, 200)}`)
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
	return import(pathToFileURL(out).href)
}

const classify = await bundle("src/custom/pool/error-classify.ts", "error-classify")
const budget = await bundle("src/custom/pool/prompt-budget.ts", "prompt-budget")
const caps = await bundle("src/custom/pool/capabilities.ts", "capabilities")
const probe = await bundle("src/custom/pool/providerProbe.ts", "provider-probe")
const keyTest = await bundle("src/custom/pool/providerKeyTest.ts", "provider-key-test")
const masking = await bundle("src/custom/licensing/masking.ts", "masking")

const fixturesDir = join(root, "fixtures/providers")
const readJson = (file) => JSON.parse(readFileSync(join(fixturesDir, file), "utf8"))

// ---------------------------------------------------------------- classification
console.log("\nclassification of real provider bodies")

const groq413 = readJson("groq_413_tpm.json")
await check("groq 413 TPM -> budget-too-large (rotate, no auto-retry)", () => {
	const cls = classify.classifyProviderError({ status: groq413.status, message: groq413.body.message })
	eq(cls, groq413.expect.classification)
	eq(classify.shouldRotate(cls), true)
	eq(caps.recordTpmFromError("groq", groq413.body.message), groq413.expect.learnedCap, "learned cap")
	return true
})

const gemini400 = readJson("gemini_400_array_overloaded.json")
await check("gemini array-wrapped 503-shaped 400 -> transient", () => {
	const err = Array.isArray(gemini400.body) ? gemini400.body[0].error : gemini400.body.error
	eq(classify.classifyProviderError({ status: gemini400.status, message: err.message, bodyCode: err.code }), "transient")
	return true
})

const orLimit = readJson("openrouter_403_key_limit.json")
await check("openrouter 403 key-limit -> credit-limit, key valid, no auto-retry", () => {
	const cls = classify.classifyProviderError({ status: orLimit.status, message: orLimit.body.error.message })
	eq(cls, "credit-limit")
	eq(classify.shouldRotate(cls), false)
	includes(orLimit.body.error.message, orLimit.expect.detailContains)
	return true
})

const expiredKey = readJson("vdevai_401_expired_key.json")
await check("expired key 401 -> auth, rotates only while another key remains", () => {
	const cls = classify.classifyProviderError({ status: expiredKey.status, message: expiredKey.body.message })
	eq(cls, expiredKey.expect.classification)
	// Never retry the same dead credential...
	eq(classify.shouldRotate(cls), expiredKey.expect.autoRetry)
	// ...but one dead key must not dead-end a pool that still has healthy keys.
	eq(classify.shouldRotateSlot(cls, true), expiredKey.expect.rotatesWhenAnotherKeyRemains)
	eq(classify.shouldRotateSlot(cls, false), false)
	// Transient failures keep rotating even on the last key (existing behaviour).
	eq(classify.shouldRotateSlot("transient", false), true)
	return true
})

const matrix = readJson("error_matrix.json")
for (const c of matrix.cases) {
	check(`${c.id} -> ${c.expect.classification}`, () => {
		const message = c.body?.error?.message ?? c.rawBody ?? ""
		const bodyCode = c.body?.error?.code
		const cls = classify.classifyProviderError({ status: c.status, message, bodyCode })
		eq(cls, c.expect.classification)
		eq(classify.shouldRotate(cls), c.expect.autoRetry)
		if (c.expect.detailContains) includes(c.rawBody ?? message, c.expect.detailContains)
		return true
	})
}

await check("empty/unparsable model output is treated as transient (rotate)", () => {
	const cls = classify.classifyProviderError({
		message: "groq returned no content (empty or unparsable response)",
	})
	eq(cls, "transient")
	eq(classify.shouldRotate(cls), true)
	return true
})

// ---------------------------------------------------------------- prompt budget
console.log("\nprompt budgeting (section-selective)")
const big = "y".repeat(6000)
const prompt = [
	"## AGENT ROLE\n" + big.slice(0, 1200),
	"## RULES\n" + big,
	"## ACT MODE VS PLAN MODE\n" + big,
	"## CAPABILITIES\n" + big,
	"## SKILLS\n" + big,
	"## EDITING FILES\n" + big,
	"## TOOL USE\n" + big,
	"## OBJECTIVE\n" + big.slice(0, 900),
	"## SYSTEM INFORMATION\n" + big.slice(0, 900),
	"## USER INSTRUCTIONS\n" + big.slice(0, 700),
].join("\n")

await check("already-fits prompt is left untouched", () => eq(budget.shrinkPrompt("## RULES\nshort", 0, 0, 8000), undefined))
await check("drops low-value sections first and keeps the essentials", () => {
	const r = budget.shrinkPrompt(prompt, 0, 0, 4500, { hasNativeTools: true })
	if (!r) throw new Error("expected a trim")
	includes(r.dropped.join(","), "SKILLS")
	includes(r.dropped.join(","), "CAPABILITIES")
	const kept = budget.splitSections(r.prompt).map((s) => s.heading)
	for (const essential of ["RULES", "EDITING FILES", "SYSTEM INFORMATION", "USER INSTRUCTIONS"]) {
		if (!kept.includes(essential)) throw new Error(`dropped essential section ${essential}`)
	}
	eq(r.truncated, false)
	return true
})
await check("tail truncation is last resort and is flagged", () => {
	const r = budget.shrinkPrompt(prompt, 0, 0, 1500, { hasNativeTools: true })
	eq(r?.truncated, true)
	eq(budget.estimateTokens(r.prompt.length, 0, 0) <= 1500, true)
	return true
})
await check("gives up when tools+messages leave no room", () => {
	eq(budget.shrinkPrompt(prompt, 60000, 60000, 6800), undefined)
})

// ---------------------------------------------------------------- masking
console.log("\nkey hygiene")
await check("strips paste artefacts (tick, quotes, zero-width)", () => {
	eq(masking.sanitizeApiKey("gsk_abc123 \u2713"), "gsk_abc123")
	eq(masking.sanitizeApiKey("\u2713gsk_abc"), "gsk_abc")
	eq(masking.sanitizeApiKey('"gsk_abc"'), "gsk_abc")
	eq(masking.sanitizeApiKey("gsk_abc\u200B"), "gsk_abc")
	return true
})

// ---------------------------------------------------------------- provider probe
console.log("\ngeneric credential probe")
globalThis.fetch = async () =>
	new Response(JSON.stringify({ data: { usage: 0.8, limit: 10, limit_remaining: 9.2, is_free_tier: false } }), {
		status: 200,
	})
await check("reads balance generically from the provider payload", async () => {
	const r = await probe.probeProvider("openrouter", "sk-or-v1-" + "a".repeat(64))
	eq(r.ok, true)
	includes(r.balance, "9.2")
	eq(r.exhausted, false)
	return true
})

globalThis.fetch = async () => new Response(JSON.stringify({ error: { message: "No auth credentials found" } }), { status: 401 })
await check("401 surfaces the provider's own wording", async () => {
	const r = await probe.probeProvider("openrouter", "sk-or-v1-" + "b".repeat(64))
	eq(r.ok, false)
	eq(r.status, 401)
	includes(r.detail, "No auth credentials")
	return true
})

await check("prefix guard catches a wrong-provider paste", () => {
	eq(probe.keyMatchesProvider("openrouter", "gsk_" + "c".repeat(48)), false)
	eq(probe.keyMatchesProvider("openrouter", "sk-or-v1-" + "c".repeat(64)), true)
	eq(probe.keyMatchesProvider("groq", "gsk_" + "c".repeat(48)), true)
	return true
})

// ---------------------------------------------------------------- key test ladder
console.log("\nsave & test ladder (mocked HTTP)")
const okChunk = {
	choices: [
		{
			message: { tool_calls: [{ id: "1", function: { name: "write_to_file", arguments: "{}" } }] },
			finish_reason: "tool_calls",
		},
	],
}
const mockFetch = (handler) => {
	globalThis.fetch = async (url, init) => handler(String(url), init)
}

mockFetch((url, init) => {
	if (url.endsWith("/models")) return new Response(JSON.stringify({ data: [{ id: "openai/gpt-oss-120b" }] }), { status: 200 })
	const body = JSON.parse(init.body)
	if (body.tool_choice === "required") return new Response(JSON.stringify(okChunk), { status: 200 })
	return new Response(JSON.stringify({ choices: [{ message: { content: "" }, finish_reason: "length" }] }), { status: 200 })
})
await check("valid key needing tool_choice=required is accepted", async () => {
	const r = await keyTest.testProviderKey("gsk_" + "d".repeat(48), "groq")
	eq(r.ok, true)
	eq(r.toolSupport, true)
	includes(r.message, "supports tool calls")
	return true
})

mockFetch((url) => {
	if (url.endsWith("/models")) return new Response(JSON.stringify({ data: [{ id: "openai/gpt-oss-120b" }] }), { status: 200 })
	return new Response(JSON.stringify({ error: { message: "Rate limit reached (RPM): Limit 30, Used 30." } }), { status: 429 })
})
await check("429 during test still accepts the key", async () => {
	const r = await keyTest.testProviderKey("gsk_" + "e".repeat(48), "groq")
	eq(r.ok, true)
	eq(r.toolSupport, false)
	includes(r.message.toLowerCase(), "temporarily")
	return true
})

mockFetch((url) => {
	if (url.endsWith("/models")) return new Response(JSON.stringify({ data: [] }), { status: 200 })
	return new Response(JSON.stringify({ error: { message: "Incorrect API key provided" } }), { status: 401 })
})
await check("401 is reported with the provider text", async () => {
	const r = await keyTest.testProviderKey("sk-" + "f".repeat(40), "openai")
	eq(r.ok, false)
	includes(r.message, "401")
	includes(r.message, "Incorrect API key")
	return true
})

mockFetch((url, init) => {
	if (url.endsWith("/key"))
		return new Response(JSON.stringify({ data: { usage: 10, limit: 10, limit_remaining: 0 } }), { status: 200 })
	if (url.endsWith("/models")) return new Response(JSON.stringify({ data: [] }), { status: 200 })
	const body = JSON.parse(init.body)
	if (body.model?.endsWith(":free")) return new Response(JSON.stringify(okChunk), { status: 200 })
	return new Response(JSON.stringify({ error: { message: "Key limit exceeded (total limit)" } }), { status: 403 })
})
await check("403 key-limit falls back to the :free model", async () => {
	const r = await keyTest.testProviderKey("sk-or-v1-" + "g".repeat(64), "openrouter")
	eq(r.ok, true)
	includes(r.model, ":free")
	includes(r.message, "supports tool calls")
	return true
})

await check("wrong-provider paste is rejected before any network call", async () => {
	let called = false
	mockFetch(() => {
		called = true
		return new Response("{}", { status: 200 })
	})
	const r = await keyTest.testProviderKey("sk-or-v1-" + "h".repeat(64), "groq")
	eq(r.ok, false)
	includes(r.message, "doesn't look like a groq key")
	eq(called, false)
	return true
})

// ---------------------------------------------------------------- diagnostics
console.log("\npool diagnostics command")
const diag = await bundle("src/custom/pool/diagnostics.ts", "diagnostics")

mockFetch((url, init) => {
	if (url.endsWith("/models")) return new Response(JSON.stringify({ data: [{ id: "openai/gpt-oss-120b" }] }), { status: 200 })
	if (url.endsWith("/key"))
		return new Response(JSON.stringify({ data: { usage: 1, limit: 10, limit_remaining: 9 } }), { status: 200 })
	return new Response(JSON.stringify(okChunk), { status: 200 })
})
await check("healthy key is reported as ready with a shareable report", async () => {
	const report = await diag.runPoolDiagnostics([{ provider: "groq", key: "gsk_" + "i".repeat(48) }])
	eq(report.rows[0].verdict, "ready")
	eq(report.ok, 1)
	const text = diag.formatDiagnosticReport(report)
	includes(text, "verdict   ready")
	includes(text, "groq")
	return true
})

mockFetch((url, init) => {
	if (url.endsWith("/key"))
		return new Response(JSON.stringify({ data: { usage: 10, limit: 10, limit_remaining: 0 } }), { status: 200 })
	if (url.endsWith("/models")) return new Response(JSON.stringify({ data: [] }), { status: 200 })
	const body = JSON.parse(init.body)
	if (body.model?.endsWith(":free")) return new Response(JSON.stringify(okChunk), { status: 200 })
	return new Response(JSON.stringify({ error: { message: "Key limit exceeded (total limit)" } }), { status: 403 })
})
await check("exhausted key with free models is reported as free-models-only", async () => {
	const report = await diag.runPoolDiagnostics([{ provider: "openrouter", key: "sk-or-v1-" + "j".repeat(64) }])
	eq(report.rows[0].verdict, "free-models-only")
	eq(report.problems, 0)
	includes(diag.formatDiagnosticReport(report), "free-models-only")
	return true
})

mockFetch((url) => {
	if (url.endsWith("/models") || url.endsWith("/key"))
		return new Response(JSON.stringify({ error: { message: "No auth credentials found" } }), { status: 401 })
	return new Response("{}", { status: 401 })
})
await check("dead key is reported invalid with the provider's help URL", async () => {
	const report = await diag.runPoolDiagnostics([{ provider: "gemini", key: "AIza" + "k".repeat(35) }])
	eq(report.rows[0].verdict, "invalid")
	eq(report.problems, 1)
	includes(report.rows[0].hint ?? "", "aistudio.google.com")
	return true
})

// ---------------------------------------------------------------- custom endpoint
console.log("\ncustom OpenAI-compatible endpoint")
mockFetch((url, init) => {
	// A self-hosted endpoint usually has no /models route.
	if (url.endsWith("/models")) return new Response("not found", { status: 404 })
	const body = JSON.parse(init.body)
	if (body.model === "my-local-model") return new Response(JSON.stringify(okChunk), { status: 200 })
	return new Response(JSON.stringify({ error: { message: `model ${body.model} not found` } }), { status: 404 })
})
await check("custom endpoint uses the supplied URL + model, no discovery needed", async () => {
	const r = await keyTest.testProviderKey("local-key", "custom", {
		baseUrl: "http://127.0.0.1:1234/v1",
		model: "my-local-model",
	})
	eq(r.ok, true)
	eq(r.toolSupport, true)
	eq(r.model, "my-local-model")
	return true
})

await check("custom endpoint without URL/model explains what is missing", async () => {
	const r = await keyTest.testProviderKey("local-key", "custom", {})
	eq(r.ok, false)
	includes(r.message, "base URL")
	return true
})

// ---------------------------------------------------------------- loop guard
console.log("\nloop detection (window guard)")
const loop = await bundle("src/core/task/loop-detection.ts", "loop-detection")

function simState() {
	return {
		consecutiveMistakeCount: 0,
		consecutiveIdenticalToolCount: 0,
		lastToolName: undefined,
		lastToolParams: undefined,
		recentToolSignatures: [],
	}
}

await check("identical calls escalate after the consecutive threshold", async () => {
	const state = simState()
	const sig = loop.toolCallSignature({ path: "hi.py", content: "x" })
	let escalated = false
	for (let i = 0; i < 5; i++) {
		const r = loop.checkRepeatedToolCall(state, "write_to_file", sig)
		if (r.hardEscalation) escalated = true
		state.lastToolName = "write_to_file"
		state.lastToolParams = sig
	}
	eq(escalated, true)
	return true
})

await check("alternating tool-call / no-tool turns still escalate (window guard)", async () => {
	// This is the real-world loop: the same edit, then a turn with no tool call
	// (which resets lastToolName), then the same edit again.
	const state = simState()
	const sig = loop.toolCallSignature({ path: "hi.py", content: "same" })
	let escalated = false
	for (let i = 0; i < 9; i++) {
		const r = loop.checkRepeatedToolCall(state, "write_to_file", sig)
		if (r.hardEscalation) escalated = true
		state.lastToolName = "write_to_file"
		state.lastToolParams = sig
		// simulate the interleaved "no usable tool call" turn
		state.lastToolName = undefined
		state.lastToolParams = undefined
	}
	eq(escalated, true, "window guard")
	return true
})

await check("genuinely different calls do not escalate", async () => {
	const state = simState()
	let escalated = false
	for (let i = 0; i < 8; i++) {
		const sig = loop.toolCallSignature({ path: `file${i}.py`, content: `v${i}` })
		const r = loop.checkRepeatedToolCall(state, "write_to_file", sig)
		if (r.hardEscalation) escalated = true
		state.lastToolName = "write_to_file"
		state.lastToolParams = sig
	}
	eq(escalated, false)
	return true
})

// ------------------------------------------- completion must end the chat
/*
 * `attempt_completion` used to execute its optional `command` (e.g. `npm run
 * dev`) *after* the result was shown, so the chat ran commands after "Task
 * Completed" and the task looked unfinished. The result must be the last thing
 * emitted, and nothing may run after it.
 */
await check("attempt_completion never executes its suggested command", () => {
	const source = readFileSync(join(root, "src/core/task/tools/handlers/AttemptCompletionHandler.ts"), "utf8")
	if (source.includes("executeCommandTool(")) {
		throw new Error("AttemptCompletionHandler still calls executeCommandTool - nothing may run after completion")
	}
	// The completion result has to be emitted after the (informational) command row.
	const commandSay = source.lastIndexOf('say("command", command')
	const resultSay = source.lastIndexOf('say("completion_result", result')
	if (commandSay === -1 || resultSay === -1) throw new Error("could not locate the completion emissions")
	if (resultSay < commandSay) throw new Error("completion_result is emitted before the command row")
	return true
})

// ---------------------------------------------------------------- summary
console.log(`\n${passed} passed, ${failures.length} failed`)
if (failures.length) {
	for (const f of failures) console.error(`- ${f.name}: ${f.error?.message ?? f.error}`)
	process.exit(1)
}
console.log("provider contract tests OK")
