import { expect } from "chai"
import { describe, it } from "mocha"
import type { ToolUse } from "../index"
import { parseAssistantMessageV2 } from "../parse-assistant-message"

/**
 * A model that writes `<attempt_completion">` (one stray quote) used to get no
 * tool call at all: the block became plain text, the completion never ran, and
 * the turn sat on "VdevAI is on it" until the user cancelled. That is the exact
 * failure reported after a `/init-pi` run.
 */
describe("parseAssistantMessageV2 malformed tool tags", () => {
	it("recognises an opening tag that ends with a stray quote", () => {
		const blocks = parseAssistantMessageV2(
			'<attempt_completion">\n<result>\ndone\n</result>\n</attempt_completion>',
		)
		const tool = blocks.find((block): block is ToolUse => block.type === "tool_use")
		expect(tool, "expected a tool_use block").to.exist
		expect(tool?.name).to.equal("attempt_completion")
		expect(tool?.params.result?.trim()).to.equal("done")
		expect(tool?.partial).to.equal(false)
	})

	it("recognises a closing tag that ends with a stray quote", () => {
		const blocks = parseAssistantMessageV2("<attempt_completion>\n<result>\ndone\n</result>\n</attempt_completion\">")
		const tool = blocks.find((block): block is ToolUse => block.type === "tool_use")
		expect(tool, "expected a closed tool_use block").to.exist
		expect(tool?.partial).to.equal(false)
	})

	it("keeps prose before the tag as text", () => {
		const blocks = parseAssistantMessageV2('All set.\n\n<attempt_completion">\n<result>\nok\n</result>\n</attempt_completion>')
		expect(blocks[0]).to.deep.include({ type: "text", content: "All set." })
		expect(blocks.some((block) => block.type === "tool_use")).to.equal(true)
	})

	it("does not rewrite the same pattern in the middle of a line", () => {
		// File content legitimately quotes the protocol; only a tag that starts its
		// own line is repaired, so `<content>` payloads stay byte-identical.
		const content = 'export const sample = \'<attempt_completion">\''
		const blocks = parseAssistantMessageV2(
			`<write_to_file>\n<path>sample.ts</path>\n<content>\n${content}\n</content>\n</write_to_file>`,
		)
		const tool = blocks.find((block): block is ToolUse => block.type === "tool_use")
		expect(tool?.name).to.equal("write_to_file")
		expect(tool?.params.content).to.contain('<attempt_completion">')
	})

	it("leaves well-formed tags alone", () => {
		const blocks = parseAssistantMessageV2("<attempt_completion>\n<result>\nok\n</result>\n</attempt_completion>")
		const tool = blocks.find((block): block is ToolUse => block.type === "tool_use")
		expect(tool?.name).to.equal("attempt_completion")
		expect(tool?.params.result?.trim()).to.equal("ok")
	})
})
