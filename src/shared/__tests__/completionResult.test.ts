import { strict as assert } from "node:assert"
import { describe, it } from "mocha"
import { sanitizeCompletionResult, sanitizePartialCompletionResult } from "../completionResult"

describe("sanitizeCompletionResult", () => {
	it("keeps a plain result untouched", () => {
		assert.equal(sanitizeCompletionResult("Fixed the bug and added tests."), "Fixed the bug and added tests.")
	})

	it("returns an empty string for missing text", () => {
		assert.equal(sanitizeCompletionResult(undefined), "")
	})

	it("drops a task_progress block nested inside result", () => {
		// The parser ends `result` at the first `</result>`, so a checklist nested
		// inside `<result>` used to render verbatim in the completion card.
		const leaked = "Done.\n<task_progress>\n- [x] inspect\n- [x] fix\n</task_progress>"
		assert.equal(sanitizeCompletionResult(leaked), "Done.")
	})

	it("drops a task_progress block with a stray quote in its opening tag", () => {
		const leaked = 'Done.\n<task_progress">\n- [x] inspect\n</task_progress>'
		assert.equal(sanitizeCompletionResult(leaked), "Done.")
	})

	it("cuts an unterminated task_progress block", () => {
		const leaked = "Done.\n<task_progress>\n- [x] inspect"
		assert.equal(sanitizeCompletionResult(leaked), "Done.")
	})

	it("removes a leaked closing result tag", () => {
		assert.equal(sanitizeCompletionResult("Done.\n</result>"), "Done.")
	})

	it("removes leaked attempt_completion tags", () => {
		assert.equal(sanitizeCompletionResult("Done.\n</attempt_completion>"), "Done.")
	})

	it("drops a nested command block", () => {
		assert.equal(sanitizeCompletionResult("Done.\n<command>npm test</command>"), "Done.")
	})

	it("keeps markdown that merely mentions the tags inline", () => {
		const prose = "The `<task_progress>` parameter now stays out of the card."
		assert.equal(sanitizeCompletionResult(prose), prose)
	})

	it("does not touch unrelated angle brackets", () => {
		const prose = "Compare a < b and use List<String> here."
		assert.equal(sanitizeCompletionResult(prose), prose)
	})

	it("keeps the content before the block and trims it", () => {
		assert.equal(sanitizeCompletionResult("  Done.\n<task_progress>\n- [x] a\n</task_progress>\n"), "Done.")
	})
})

describe("sanitizePartialCompletionResult", () => {
	it("hides a half-written trailing tag while streaming", () => {
		assert.equal(sanitizePartialCompletionResult("Done.\n<task_pro"), "Done.")
		assert.equal(sanitizePartialCompletionResult("Done.\n<"), "Done.")
		assert.equal(sanitizePartialCompletionResult("Done.\n</"), "Done.")
	})

	it("leaves partial prose alone", () => {
		assert.equal(sanitizePartialCompletionResult("Working on it"), "Working on it")
	})

	it("returns undefined for empty input", () => {
		assert.equal(sanitizePartialCompletionResult(undefined), undefined)
	})
})
