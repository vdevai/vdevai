import type { ClineMessage } from "@shared/ExtensionMessage"
import { describe, expect, it } from "vitest"
import { filterVerboseMessages, isVerboseOnlyMessage } from "./messageUtils"

const say = (value: string, ts = 1): ClineMessage => ({
	type: "say",
	say: value as ClineMessage["say"],
	text: "x",
	ts,
})

const ask = (value: string, ts = 1): ClineMessage => ({
	type: "ask",
	ask: value as ClineMessage["ask"],
	text: "x",
	ts,
})

describe("isVerboseOnlyMessage", () => {
	it("treats completed machine-work say rows as verbose-only", () => {
		expect(isVerboseOnlyMessage(say("tool"))).toBe(true)
		expect(isVerboseOnlyMessage(say("command"))).toBe(true)
		expect(isVerboseOnlyMessage(say("command_output"))).toBe(true)
		expect(isVerboseOnlyMessage(say("use_mcp_server"))).toBe(true)
		expect(isVerboseOnlyMessage(say("browser_action"))).toBe(true)
		expect(isVerboseOnlyMessage(say("checkpoint_created"))).toBe(true)
	})

	it("keeps plain-English output rows visible", () => {
		expect(isVerboseOnlyMessage(say("text"))).toBe(false)
		expect(isVerboseOnlyMessage(say("completion_result"))).toBe(false)
		expect(isVerboseOnlyMessage(say("reasoning"))).toBe(false)
	})

	it("never hides approval asks so tasks cannot stall", () => {
		expect(isVerboseOnlyMessage(ask("tool"))).toBe(false)
		expect(isVerboseOnlyMessage(ask("command"))).toBe(false)
		expect(isVerboseOnlyMessage(ask("use_mcp_server"))).toBe(false)
	})
})

describe("filterVerboseMessages", () => {
	const messages: ClineMessage[] = [
		say("text", 1),
		say("tool", 2),
		say("command_output", 3),
		ask("command", 4),
		say("completion_result", 5),
	]

	it("returns the list untouched when verbose is ON", () => {
		expect(filterVerboseMessages(messages, true)).toHaveLength(messages.length)
	})

	it("drops machine-work rows but keeps text, asks and results when verbose is OFF", () => {
		const visible = filterVerboseMessages(messages, false)
		expect(visible.map((m) => m.say ?? m.ask)).toEqual(["text", "command", "completion_result"])
	})
})

describe("routing noise in plain mode", () => {
	const trace = (ts: number): ClineMessage => ({
		type: "say",
		say: "provider_trace" as ClineMessage["say"],
		text: JSON.stringify({ events: [{ kind: "success", provider: "openrouter" }] }),
		ts,
	})

	it("hides a lone routing row so it never repeats in plain mode", () => {
		expect(filterVerboseMessages([say("text", 1), trace(2)], false)).toHaveLength(1)
	})

	it("collapses a run of routing rows into one summary carrying the count", () => {
		const visible = filterVerboseMessages([trace(1), trace(2), trace(3), say("text", 4)], false)
		expect(visible).toHaveLength(2)
		const summary = JSON.parse(visible[0].text ?? "{}") as { collapsed?: number }
		expect(summary.collapsed).toBe(3)
	})

	it("keeps every routing row when verbose is ON", () => {
		expect(filterVerboseMessages([trace(1), trace(2), trace(3)], true)).toHaveLength(3)
	})
})
