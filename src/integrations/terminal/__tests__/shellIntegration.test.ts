import { describe, it } from "mocha"
import "should"
import { parseShellIntegrationChunk } from "../shellIntegration"

describe("parseShellIntegrationChunk", () => {
	it("reports no completion for ordinary output", () => {
		const result = parseShellIntegrationChunk("ordinary output\n", false)

		result.hasCompletionMarker.should.equal(false)
		;(result.exitCode === undefined).should.equal(true)
		result.data.should.equal("ordinary output\n")
	})

	it("detects the end marker and exit code", () => {
		const result = parseShellIntegrationChunk("done\n]633;D;0\n", false)

		result.hasCompletionMarker.should.equal(true)
		result.exitCode!.should.equal(0)
		result.data.should.equal("done\n")
	})

	it("detects the end marker even without an exit code", () => {
		const result = parseShellIntegrationChunk("]633;D\n", false)

		result.hasCompletionMarker.should.equal(true)
		;(result.exitCode === undefined).should.equal(true)
		result.data.should.equal("")
	})

	it("preserves the first chunk so shell-integration extraction still works", () => {
		const firstChunk = "]633;C\ndone\n]633;D;0\n"
		const result = parseShellIntegrationChunk(firstChunk, true)

		result.hasCompletionMarker.should.equal(true)
		result.data.should.equal(firstChunk)
	})

	it("strips prompt bookkeeping after the marker on later chunks", () => {
		const result = parseShellIntegrationChunk("result\n]633;D;1\nprompt$ \n", false)

		result.hasCompletionMarker.should.equal(true)
		result.exitCode!.should.equal(1)
		result.data.should.equal("result\n")
	})
})
