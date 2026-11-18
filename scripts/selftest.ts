/*
 * Copyright 2026 OmniAgent contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 *
 * Dependency-free self-test for the pure logic of the Day-1 MVP:
 *  - offline license verification (Ed25519, fixture key)
 *  - secret masking
 *  - savings accounting + daily rollover + share text
 *
 * Run with: npm run selftest
 */

import { normalizeToolAliases } from "../src/core/assistant-message/normalize-tool-aliases"
import { parseAssistantMessageV2 } from "../src/core/assistant-message/parse-assistant-message"
import { maskSecret } from "../src/custom/licensing/masking"
import { parseLicenseKey, verifyLicenseKey } from "../src/custom/licensing/verify"
import { buildShareText, SavingsTracker } from "../src/custom/savings/SavingsTracker"

let passed = 0
let failed = 0

function check(name: string, condition: boolean, detail?: unknown) {
	if (condition) {
		passed++
		console.log(`  ✔ ${name}`)
	} else {
		failed++
		console.error(`  ✖ ${name}`, detail === undefined ? "" : detail)
	}
}

// Fixture: a real key signed by the vendor key whose public half is embedded in
// src/custom/licensing/publicKey.ts (kid omni-2026-01, exp 2027-09-06).
const FIXTURE =
	"OMNI-eyJraWQiOiJvbW5pLTIwMjYtMDEiLCJzdWIiOiJkZW1vQG9tbmlhZ2VudC5kZXYiLCJlbWFpbCI6ImRlbW9Ab21uaWFnZW50LmRldiIsInRpZXIiOiJwcm8iLCJpYXQiOjE3OTQ0ODkzNzAsImV4cCI6MTgyNjAyNTM3MH0.eZUDCxxhyIqFtCYB1d-VrBpUFc09mEMV2ov6nen7EwYFQwn-2TrSOHFo3gmyRG7p3C8KJLvs_jgADAhmJNwGDA"
const ISSUED_AT_MS = 1794489370 * 1000
const EXPIRES_AT_MS = 1826025370 * 1000

function base64url(input: string): string {
	return Buffer.from(input, "utf8").toString("base64url")
}

console.log("\nlicense verification")
const valid = verifyLicenseKey(FIXTURE, ISSUED_AT_MS + 86_400_000)
check("valid Pro key is accepted", valid.valid, valid)
check("valid key reports tier=pro", valid.valid && valid.claims.tier === "pro")
check("valid key carries the buyer email", valid.valid && valid.claims.email === "demo@omniagent.dev")
check("parseLicenseKey reads claims without verifying", parseLicenseKey(FIXTURE)?.kid === "omni-2026-01")
check("expired key is rejected", !verifyLicenseKey(FIXTURE, EXPIRES_AT_MS + 1000).valid)
check("missing prefix is rejected", !verifyLicenseKey(FIXTURE.replace("OMNI-", "CLINE-"), ISSUED_AT_MS).valid)
check("garbage is rejected", !verifyLicenseKey("not-a-license", ISSUED_AT_MS).valid)
check("empty key is rejected", !verifyLicenseKey("   ", ISSUED_AT_MS).valid)

const tamperedSignature = FIXTURE.slice(0, -3) + (FIXTURE.endsWith("GDA") ? "AAA" : "AAA")
const tamperResult = verifyLicenseKey(tamperedSignature, ISSUED_AT_MS)
check("tampered signature is rejected", !tamperResult.valid, tamperResult)
check("tampered signature reason mentions signature", !tamperResult.valid && /signature/i.test(tamperResult.reason), tamperResult)

const [prefix, rest] = FIXTURE.split("-", 2)
const [payload, signature] = rest.split(".")
const unknownKidPayload = base64url(JSON.stringify({ kid: "does-not-exist", tier: "pro" }))
const unknownKid = verifyLicenseKey(`${prefix}-${unknownKidPayload}.${signature}`, ISSUED_AT_MS)
check("unknown signing key is rejected", !unknownKid.valid && /Unknown signing key/i.test(unknownKid.reason), unknownKid)

const freeTierPayload = base64url(JSON.stringify({ kid: "omni-2026-01", tier: "free" }))
check("non-Pro tier is rejected", !verifyLicenseKey(`${prefix}-${freeTierPayload}.${signature}`, ISSUED_AT_MS).valid)

console.log("\nsecret masking")
check(
	"long secret keeps head/tail only",
	maskSecret("sk-abcdefghijklmnop1234") === "sk-••••••••1234",
	maskSecret("sk-abcdefghijklmnop1234"),
)
check("short secret is fully masked", !/[a-z0-9]/i.test(maskSecret("abc123")), maskSecret("abc123"))

console.log("\nsavings accounting")
const store = new Map<string, unknown>()
const memento = {
	get: <T>(key: string, fallback?: T): T | undefined => (store.has(key) ? (store.get(key) as T) : fallback),
	update: async (key: string, value: unknown) => {
		store.set(key, value)
	},
	keys: () => [...store.keys()],
}
const tracker = SavingsTracker.get(memento as never)
const today = new Date().toISOString().slice(0, 10)
store.set("vdevai.savings.v1", { day: today, todayUsd: 0, todayTokens: 0, lifetimeUsd: 0, lifetimeTokens: 0 })

const counted = await tracker.record("omniroute", 1_000_000, 0, 0)
const afterFree = tracker.summarize()
check("free-pool usage is counted", counted)
check("1M input tokens ≈ $3.00 saved (frontier $3/MTok)", Math.abs(afterFree.todayUsd - 3) < 1e-9, afterFree)
check("tokens are accumulated", afterFree.todayTokens === 1_000_000)

const notCounted = await tracker.record("openai", 1_000_000, 0, 0)
check("paid provider usage is NOT counted", !notCounted)
check("paid usage does not change savings", tracker.summarize().todayUsd === afterFree.todayUsd)

await tracker.record("ollama", 0, 100_000, 0)
check("100k output tokens ≈ $1.50 saved", Math.abs(tracker.summarize().todayUsd - 4.5) < 1e-9, tracker.summarize())
const beforeCost = tracker.summarize().todayUsd
await tracker.record("omniroute", 1_000_000, 0, 1)
check("actual gateway cost is subtracted", Math.abs(tracker.summarize().todayUsd - beforeCost - 2) < 1e-9)

store.set("vdevai.savings.v1", { day: "2000-01-01", todayUsd: 99, todayTokens: 1, lifetimeUsd: 99, lifetimeTokens: 1 })
const rolled = tracker.summarize()
check("daily bucket rolls over", rolled.todayUsd === 0 && rolled.todayTokens === 0, rolled)
check("lifetime totals survive rollover", rolled.lifetimeUsd === 99)

check("share text mentions the saved amount", buildShareText({ todayUsd: 4.8, todayTokens: 123456 }).includes("~$4.80"))
check("share text mentions tokens", buildShareText({ todayUsd: 4.8, todayTokens: 123456 }).includes("123,456"))
check("share text includes hashtags", buildShareText({ todayUsd: 1, todayTokens: 1 }).includes("#VdevAI"))

console.log("\ntool alias normalisation")
check(
	"<write_file> becomes <write_to_file>",
	normalizeToolAliases("<write_file><path>a.py</path><content>x</content></write_file>").includes("<write_to_file>"),
)
check("closing </write_file> is rewritten", normalizeToolAliases("</write_file>") === "</write_to_file>")
check("<create_file> is rewritten", normalizeToolAliases("<create_file>").includes("<write_to_file>"))
check(
	"<write_file> block is fully closed",
	normalizeToolAliases("<write_file></write_file>") === "<write_to_file></write_to_file>",
)
check(
	"canonical tags are untouched",
	normalizeToolAliases("<write_to_file></write_to_file>") === "<write_to_file></write_to_file>",
)
check("<bash> maps to <execute_command>", normalizeToolAliases("<bash>ls</bash>").includes("<execute_command>"))
check("<cmd> maps to <command>", normalizeToolAliases("<cmd>ls</cmd>").includes("<command>ls</command>"))
check("unknown tags are untouched", normalizeToolAliases("<foo>bar</foo>") === "<foo>bar</foo>")
check("plain text is untouched", normalizeToolAliases("no tags here") === "no tags here")

console.log("\nparser integration (alias -> tool use)")
const parsed = parseAssistantMessageV2(
	'Thinking...\n<write_file><path>hai.py</path><content>print("hai")</content></write_file>',
) as Array<{ type: string; name?: string; params?: Record<string, string> }>
const toolUse = parsed.find((block) => block.type === "tool_use")
check(
	"alias block is parsed as a tool_use",
	Boolean(toolUse),
	parsed.map((b) => b.type),
)
check("tool name is canonical write_to_file", toolUse?.name === "write_to_file", toolUse?.name)
check("path param parsed", toolUse?.params?.path === "hai.py", toolUse?.params)
check("content param parsed", toolUse?.params?.content === 'print("hai")', toolUse?.params)

console.log(`\n${failed === 0 ? "✔ PASS" : "✖ FAIL"} — ${passed} passed, ${failed} failed\n`)
process.exit(failed === 0 ? 0 : 1)
