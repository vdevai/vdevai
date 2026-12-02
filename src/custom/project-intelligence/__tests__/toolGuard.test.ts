import { CLINE_MCP_TOOL_IDENTIFIER } from "@shared/mcp"
import { ClineDefaultTool } from "@shared/tools"
import { expect } from "chai"
import { describe, it } from "mocha"
import {
	finishProjectIntelligenceIndexing,
	isProjectIntelligenceForbiddenTool,
	PI_FORBIDDEN_TOOLS,
	projectIntelligenceToolError,
} from "../toolGuard"

describe("Project Intelligence tool guard", () => {
	it("blocks every mutating or side-effecting tool during indexing", () => {
		for (const tool of [
			ClineDefaultTool.BASH,
			ClineDefaultTool.FILE_NEW,
			ClineDefaultTool.FILE_EDIT,
			ClineDefaultTool.APPLY_PATCH,
			ClineDefaultTool.NEW_RULE,
			ClineDefaultTool.MCP_USE,
			ClineDefaultTool.USE_SKILL,
			ClineDefaultTool.USE_SUBAGENTS,
			ClineDefaultTool.NEW_TASK,
		]) {
			expect(isProjectIntelligenceForbiddenTool(tool), tool).to.equal(true)
		}
		expect(PI_FORBIDDEN_TOOLS.size).to.be.greaterThan(0)
		expect(isProjectIntelligenceForbiddenTool(`filesystem${CLINE_MCP_TOOL_IDENTIFIER}write_file`)).to.equal(true)
	})

	it("allows the read-only indexing tools", () => {
		for (const tool of [
			ClineDefaultTool.FILE_READ,
			ClineDefaultTool.LIST_FILES,
			ClineDefaultTool.SEARCH,
			ClineDefaultTool.LIST_CODE_DEF,
			ClineDefaultTool.ATTEMPT,
		]) {
			expect(isProjectIntelligenceForbiddenTool(tool), tool).to.equal(false)
		}
	})

	it("returns a tool error that steers back to list_files/read_file", () => {
		const message = projectIntelligenceToolError(ClineDefaultTool.FILE_NEW)
		expect(message).to.contain("disabled while indexing")
		expect(message).to.contain("list_files")
		expect(message).to.contain("read_file")
		expect(message).to.contain("<pi_init>")
	})

	it("releases the read-only guard when the indexing task completes", () => {
		const taskState = { projectIntelligenceIndexing: true }

		finishProjectIntelligenceIndexing(taskState, "/init-pi")
		expect(taskState.projectIntelligenceIndexing).to.equal(false)

		const followUpState = { projectIntelligenceIndexing: true }
		finishProjectIntelligenceIndexing(followUpState, "Fix the onboarding copy")
		expect(followUpState.projectIntelligenceIndexing).to.equal(true)
	})
})
