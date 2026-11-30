import { describe, expect, it } from "vitest"
import {
	COMMAND_LABEL_COMPLETED,
	COMMAND_LABEL_EXECUTING,
	COMMAND_LABEL_PENDING,
	COMMAND_LABEL_SUGGESTED,
	classifyCommandRow,
	commandRowLabel,
} from "../commandRowState"

const row = (over: Partial<Parameters<typeof classifyCommandRow>[0]> = {}) =>
	classifyCommandRow({ isCommand: true, isAsk: true, isLast: true, hasOutput: false, ...over })

describe("command row state", () => {
	it("is pending only for an unanswered ask", () => {
		expect(row()).toEqual({ pending: true, executing: false, completed: false, suggested: false })
		expect(commandRowLabel(row())).toBe(COMMAND_LABEL_PENDING)
	})

	it("stops saying 'ready to run' as soon as output arrives", () => {
		const state = row({ hasOutput: true })
		expect(state).toEqual({ pending: false, executing: true, completed: false, suggested: false })
		expect(commandRowLabel(state)).toBe(COMMAND_LABEL_EXECUTING)
	})

	it("reports a finished command, never a pending prompt", () => {
		// Regression: a completed task still showed "VdevAI is ready to run this
		// command" for the last command, which read as a stuck task.
		for (const over of [{ commandCompleted: true }, { commandCompleted: true, hasOutput: true }]) {
			const state = row(over)
			expect(state.completed).toBe(true)
			expect(state.pending).toBe(false)
			expect(state.suggested).toBe(false)
			expect(commandRowLabel(state)).toBe(COMMAND_LABEL_COMPLETED)
		}
	})

	it("labels an ask the task moved past as a suggestion, not a pending prompt", () => {
		// Regression: `attempt_completion` suggests a verification command; typing a
		// follow-up instead of approving left the row reading either "ready to run
		// this command" or "Skipped", both wrong.
		const state = row({ isLast: false })
		expect(state.suggested).toBe(true)
		expect(state.pending).toBe(false)
		expect(commandRowLabel(state)).toBe(COMMAND_LABEL_SUGGESTED)
	})

	it("treats an approved say row as running before output arrives", () => {
		const state = row({ isAsk: false })
		expect(state.pending).toBe(false)
		expect(state.suggested).toBe(false)
		expect(state.executing).toBe(true)
		expect(commandRowLabel(state)).toBe(COMMAND_LABEL_EXECUTING)
	})

	it("is inert for non-command rows", () => {
		const state = row({ isCommand: false })
		expect(state).toEqual({ pending: false, executing: false, completed: false, suggested: false })
	})
})
