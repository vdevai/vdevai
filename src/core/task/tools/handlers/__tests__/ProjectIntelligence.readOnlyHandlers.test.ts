import { expect } from "chai"
import { describe, it } from "mocha"
import { TaskState } from "../../../TaskState"
import { ApplyPatchHandler } from "../ApplyPatchHandler"
import { NewTaskHandler } from "../NewTaskHandler"
import { UseSubagentsToolHandler } from "../SubagentToolHandler"
import { UseMcpToolHandler } from "../UseMcpToolHandler"
import { UseSkillToolHandler } from "../UseSkillToolHandler"
import { WriteToFileToolHandler } from "../WriteToFileToolHandler"

describe("Project Intelligence read-only handler guards", () => {
	const handlers = [
		["write_to_file", () => new WriteToFileToolHandler({} as any)],
		["replace_in_file", () => new WriteToFileToolHandler({} as any)],
		["apply_patch", () => new ApplyPatchHandler({} as any)],
		["new_task", () => new NewTaskHandler()],
		["use_mcp_tool", () => new UseMcpToolHandler()],
		["use_skill", () => new UseSkillToolHandler()],
		["use_subagents", () => new UseSubagentsToolHandler()],
	] as const

	for (const [name, create] of handlers) {
		it(`blocks ${name} while indexing`, async () => {
			const taskState = new TaskState()
			taskState.projectIntelligenceIndexing = true
			const result = await (create() as any).execute({ taskState } as any, { name, params: {} } as any)
			expect(String(result)).to.contain("disabled while indexing Project Intelligence")
		})
	}

	it("does not block a normal task", async () => {
		const handler = new WriteToFileToolHandler({} as any)
		const taskState = new TaskState()
		// No parameters: the normal missing-parameter path runs instead of the
		// Project Intelligence guard.
		const result = await handler.execute(
			{
				taskState,
				api: { getModel: () => ({ id: "test-model" }) },
				services: {
					diffViewProvider: { reset: async () => {} },
					stateManager: {
						getApiConfiguration: () => ({ planModeApiProvider: "test", actModeApiProvider: "test" }),
						getGlobalSettingsKey: () => "act",
					},
				},
				callbacks: { sayAndCreateMissingParamError: async () => "missing" },
			} as any,
			{ name: "write_to_file", params: {} } as any,
		)
		expect(String(result)).to.equal("missing")
	})
})
