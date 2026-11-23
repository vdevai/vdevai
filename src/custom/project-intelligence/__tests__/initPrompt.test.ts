import { expect } from "chai"
import { describe, it } from "mocha"
import { PI_FILE_BUDGETS, PI_INIT_MARKER } from "../constants"
import { buildProjectIntelligenceInitPrompt } from "../initPrompt"

describe("Project Intelligence init prompt", () => {
	it("starts with the init marker and asks for a single <pi_init> block", () => {
		const prompt = buildProjectIntelligenceInitPrompt()
		expect(prompt.startsWith(PI_INIT_MARKER)).to.equal(true)
		expect(prompt).to.contain("<pi_init>")
		expect(prompt).to.contain("<overview>")
		expect(prompt).to.contain("<patterns>")
		expect(prompt).to.contain("<progress>")
	})

	it("is read-only and spells out the budgets", () => {
		const prompt = buildProjectIntelligenceInitPrompt()
		expect(prompt).to.contain("Read only")
		expect(prompt).to.contain("Do not run terminal commands")
		expect(prompt).to.contain("Never call execute_command")
		expect(prompt).to.contain("Use list_files")
		expect(prompt).to.contain(String(PI_FILE_BUDGETS.overview))
		expect(prompt).to.contain(String(PI_FILE_BUDGETS.patterns))
		expect(prompt).to.contain(String(PI_FILE_BUDGETS.progress))
	})

	it("switches wording for refreshes without exposing internals twice", () => {
		const prompt = buildProjectIntelligenceInitPrompt()
		expect(prompt).to.contain("Create or refresh this repository's Project Intelligence notes")
		expect(prompt).to.contain("keep every fact that is still true")
	})
})
