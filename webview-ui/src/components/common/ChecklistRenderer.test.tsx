import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import ChecklistRenderer from "./ChecklistRenderer"

describe("ChecklistRenderer", () => {
	it("collapses consecutive duplicate checklist steps", () => {
		const text = [
			"- [x] Let me examine the key copy sources",
			"- [ ] Let me find every GitHub-signup phrasing string",
			"- [ ] Let me find every GitHub-signup phrasing string",
			"- [ ] Let me read the SetupWizard sign-in blocks",
		].join("\n")

		render(<ChecklistRenderer text={text} />)

		expect(screen.getAllByText("Let me find every GitHub-signup phrasing string")).toHaveLength(1)
		expect(screen.getAllByText("Let me examine the key copy sources")).toHaveLength(1)
		expect(screen.getAllByText("Let me read the SetupWizard sign-in blocks")).toHaveLength(1)
	})

	it("keeps non-consecutive repeats of the same step", () => {
		const text = ["- [ ] Step one", "- [ ] Step two", "- [ ] Step one"].join("\n")

		render(<ChecklistRenderer text={text} />)

		expect(screen.getAllByText("Step one")).toHaveLength(2)
	})
})
