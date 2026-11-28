import { expect } from "chai"
import { MAX_OUTPUT_LINE_CHARS, MAX_OUTPUT_RESULT_BYTES } from "../constants"
import { processOutputLines, truncateOutputLine } from "../processOutput"

describe("processOutputLines", () => {
	it("returns small output unchanged", () => {
		const output = ["first", "second", "third"]

		expect(processOutputLines(output)).to.equal("first\nsecond\nthird")
	})

	it("returns an empty string when there was no output", () => {
		expect(processOutputLines([])).to.equal("")
	})

	it("truncates a single minified line instead of handing it to the model whole", () => {
		// Regression: `grep` across .next/server/** returned 20 lines / 541KB
		// (generated HTML is one long line per file). The result was ~135k
		// tokens, so the next VdevAI Cloud request failed with 413
		// CONTEXT_TOO_LARGE instead of the agent compacting and continuing.
		const minified = "x".repeat(541 * 1024)
		const output = processOutputLines(["before", minified, "after"])

		expect(Buffer.byteLength(output, "utf8")).to.be.at.most(MAX_OUTPUT_RESULT_BYTES)
		expect(output).to.contain("more characters on this line")
		expect(output).to.contain("before")
		expect(output).to.contain("after")
	})

	it("handles the 20-line / 541KB grep result that produced 413 CONTEXT_TOO_LARGE", () => {
		const html = "x".repeat(27 * 1024)
		const lines = [`./page.html:1:${html}`, ...Array.from({ length: 18 }, () => html), `./tail.html:1:${html}`]
		const output = processOutputLines(lines)

		expect(Buffer.byteLength(output, "utf8")).to.be.at.most(MAX_OUTPUT_RESULT_BYTES)
		expect(output).to.contain("./page.html:1:")
		expect(output).to.contain("./tail.html:1:")
	})

	it("bounds many long lines by bytes, not just by line count", () => {
		const lines = Array.from({ length: 500 }, (_, index) => `${index}:${"y".repeat(5_000)}`)
		const output = processOutputLines(lines)

		expect(Buffer.byteLength(output, "utf8")).to.be.at.most(MAX_OUTPUT_RESULT_BYTES)
		expect(output).to.contain("lines /")
		expect(output).to.contain("omitted")
	})

	it("keeps the head and the tail when the line limit is exceeded", () => {
		const lines = Array.from({ length: 100 }, (_, index) => `line-${index}`)
		const output = processOutputLines(lines, 10)

		expect(output).to.contain("line-0")
		expect(output).to.contain("line-99")
		expect(output).to.match(/\d+ lines \/ \d+ (?:B|KB) omitted/)
		expect(output).to.not.contain("line-50")
	})

	it("honours an explicit byte budget", () => {
		const lines = Array.from({ length: 50 }, () => "z".repeat(500))
		const output = processOutputLines(lines, 500, 4 * 1024)

		expect(Buffer.byteLength(output, "utf8")).to.be.at.most(4 * 1024)
	})
})

describe("truncateOutputLine", () => {
	it("leaves short lines untouched", () => {
		expect(truncateOutputLine("short line")).to.equal("short line")
	})

	it("reports how much of an oversized line was dropped", () => {
		const line = "a".repeat(MAX_OUTPUT_LINE_CHARS + 500)
		const result = truncateOutputLine(line)

		expect(result.startsWith("a".repeat(MAX_OUTPUT_LINE_CHARS))).to.equal(true)
		expect(result).to.contain("500 more characters on this line")
	})

	it("strips a trailing carriage return", () => {
		expect(truncateOutputLine("windows line\r")).to.equal("windows line")
	})
})
