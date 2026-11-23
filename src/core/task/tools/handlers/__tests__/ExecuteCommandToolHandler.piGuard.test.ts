import { expect } from "chai"
import { describe, it } from "mocha"
import { TaskState } from "../../../TaskState"
import { ExecuteCommandToolHandler } from "../ExecuteCommandToolHandler"

/**
 * Project Intelligence indexing is a read-only task: shell commands are refused
 * so a recursive listing (e.g. including node_modules) cannot blow a free-tier
 * TPM budget.
 */
describe("ExecuteCommandToolHandler Project Intelligence guard", () => {
	it("refuses commands while the indexing task is running", async () => {
		const handler = new ExecuteCommandToolHandler({} as any)
		const taskState = new TaskState()
		taskState.projectIntelligenceIndexing = true

		const result = await handler.execute(
			{ taskState } as any,
			{
				name: "execute_command",
				params: { command: "ls -R -d */*", requires_approval: "false" },
			} as any,
		)

		expect(String(result)).to.contain("Command execution is disabled while indexing Project Intelligence")
	})

	it("does not interfere with normal tasks", () => {
		const taskState = new TaskState()
		expect(taskState.projectIntelligenceIndexing).to.equal(false)
	})
})
