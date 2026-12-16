import { describe, it } from "mocha"
import "should"
import { continuationPrompt, summarizeTask } from "../contextManagement"

describe("continuationPrompt", () => {
	it("keeps the summary-only shape when no anchor is available", () => {
		const prompt = continuationPrompt("THE SUMMARY")

		prompt.should.containEql("THE SUMMARY")
		prompt.should.not.containEql("authoritative - copied verbatim")
		prompt.should.not.containEql("<user_message>")
	})

	it("injects the deterministic anchor and makes it outrank the summary", () => {
		const prompt = continuationPrompt(
			"THE SUMMARY",
			"## ACTIVE USER REQUEST (authoritative)\n<user_message>\ndo the three new tasks\n</user_message>",
		)

		prompt.should.containEql("do the three new tasks")
		prompt.should.containEql("OUTRANKS the summary")
	})
})

describe("summarizeTask", () => {
	it("anchors the summarizer on the follow-up instead of the original task", () => {
		const prompt = summarizeTask({ enabled: false })

		prompt.should.containEql("## CURRENT ACTIVE REQUEST (EXECUTE ONLY THIS)")
		prompt.should.containEql("newest <feedback>")
		prompt.should.containEql("already completed")
		prompt.should.containEql("## REQUIRED FILES")
	})

	it("asks for a fresh checklist only when a new request started", () => {
		summarizeTask({ enabled: true }).should.not.containEql("FRESH task_progress checklist")
		summarizeTask({ enabled: true }, undefined, false, { requiresFreshChecklist: true }).should.containEql(
			"FRESH task_progress checklist",
		)
	})
})
