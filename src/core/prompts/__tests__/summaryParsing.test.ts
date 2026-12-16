import { expect } from "chai"
import { describe, it } from "mocha"
import { parseRequiredFiles } from "../summaryParsing"

describe("parseRequiredFiles", () => {
	it("parses the three-section schema heading", () => {
		const summary = [
			"## CURRENT ACTIVE REQUEST (EXECUTE ONLY THIS)",
			"fix the buttons",
			"",
			"## KEY TECHNICAL STATE",
			"- Active progress: wiring",
			"",
			"## REQUIRED FILES",
			"- src/core/task/index.ts",
			"- webview-ui/src/custom/pool/MissionHud.tsx",
		].join("\n")

		expect(parseRequiredFiles(summary)).to.deep.equal(["src/core/task/index.ts", "webview-ui/src/custom/pool/MissionHud.tsx"])
	})

	it("parses the legacy numbered section", () => {
		const summary = "9. Required Files:\n- src/main.js\n- src/app.ts\n\n10. Most recent user message"
		expect(parseRequiredFiles(summary)).to.deep.equal(["src/main.js", "src/app.ts"])
	})

	it("stops at the next section", () => {
		const summary = "## REQUIRED FILES\n- src/a.ts\n\n## NOTES\n- not a file"
		expect(parseRequiredFiles(summary)).to.deep.equal(["src/a.ts"])
	})

	it("returns nothing when the section is absent or empty", () => {
		expect(parseRequiredFiles(undefined)).to.deep.equal([])
		expect(parseRequiredFiles("## CURRENT ACTIVE REQUEST\n- do the thing")).to.deep.equal([])
		expect(parseRequiredFiles("## REQUIRED FILES")).to.deep.equal([])
	})

	it("ignores the bracketed placeholder from the prompt example", () => {
		const summary = "## REQUIRED FILES\n- [file path 1]\n- src/real.ts"
		expect(parseRequiredFiles(summary)).to.deep.equal(["src/real.ts"])
	})
})
