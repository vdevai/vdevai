import assert from "node:assert/strict"
import { describe, it } from "mocha"
import {
	isLikelyLongRunningCommand,
	resolveCommandTimeoutSeconds,
	resolveCompletionCommandTimeoutSeconds,
} from "../ExecuteCommandToolHandler"

describe("ExecuteCommandToolHandler timeout policy", () => {
	it("returns undefined when managed timeout is disabled", () => {
		const timeout = resolveCommandTimeoutSeconds("npm test", undefined, false)
		assert.equal(timeout, undefined)
	})

	it("uses explicit timeout when provided", () => {
		const timeout = resolveCommandTimeoutSeconds("npm test", "45", true)
		assert.equal(timeout, 45)
	})

	it("falls back to default timeout for short commands", () => {
		const timeout = resolveCommandTimeoutSeconds("ls -la", undefined, true)
		assert.equal(timeout, 30)
	})

	it("uses extended timeout for known long-running commands", () => {
		const timeout = resolveCommandTimeoutSeconds("npm run build", undefined, true)
		assert.equal(timeout, 300)
	})

	it("detects common long-running command families", () => {
		assert.equal(isLikelyLongRunningCommand("cargo build --release"), true)
		assert.equal(isLikelyLongRunningCommand("docker build ."), true)
		assert.equal(isLikelyLongRunningCommand("pytest -q"), true)
	})
})

describe("attempt_completion command wait budget", () => {
	// Regression: the completion command used to be awaited with no timeout, so a
	// dev server (`npm run dev`) blocked the final completion ask forever and the
	// chat showed "Task Completed" together with "ready to run this command".
	it("never waits unbounded for a server-style command", () => {
		const timeout = resolveCompletionCommandTimeoutSeconds("npm run dev")
		assert.equal(typeof timeout, "number")
		assert.ok(timeout > 0 && timeout <= 30, `expected a short grace period, got ${timeout}`)
	})

	it("gives builds and tests their long budget (their output is the point)", () => {
		assert.equal(resolveCompletionCommandTimeoutSeconds("npm run build"), 300)
		assert.equal(resolveCompletionCommandTimeoutSeconds("pytest -q"), 300)
	})

	it("bounds one-shot demo commands to the short grace period", () => {
		assert.equal(resolveCompletionCommandTimeoutSeconds("open http://localhost:3001"), 10)
		assert.equal(resolveCompletionCommandTimeoutSeconds("ls -la"), 10)
	})
})
