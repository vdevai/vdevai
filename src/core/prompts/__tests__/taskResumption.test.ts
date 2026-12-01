import { describe, it } from "mocha"
import "should"
import { formatResponse } from "../responses"

describe("formatResponse.taskResumption", () => {
	it("pins the active follow-up after earlier completed work", () => {
		const [resumption] = formatResponse.taskResumption(
			"act",
			"2 minutes ago",
			"/workspace",
			false,
			undefined,
			false,
			true,
			"implement verbose mode",
		)

		resumption.should.containEql("Earlier work in this task was already COMPLETED")
		resumption.should.containEql("<user_message>\nimplement verbose mode\n</user_message>")
		resumption.should.containEql("Do NOT go back to, reassess, or redo an earlier request")
		resumption.should.containEql("including the task this conversation originally started with")
	})

	it("keeps the completed-task wording when there is no active request", () => {
		const [resumption] = formatResponse.taskResumption("act", "2 minutes ago", "/workspace", false, undefined, false, true)

		resumption.should.containEql("The previous task was already COMPLETED")
		resumption.should.containEql("Treat the new instructions below as a fresh follow-up")
		resumption.should.not.containEql("<user_message>")
	})

	it("pins the latest request for an interrupted non-completed task", () => {
		const [resumption] = formatResponse.taskResumption(
			"act",
			"1 minute ago",
			"/workspace",
			false,
			undefined,
			false,
			false,
			"fix the resume flow",
		)

		resumption.should.containEql("This task was interrupted")
		resumption.should.containEql("<user_message>\nfix the resume flow\n</user_message>")
		resumption.should.containEql("Continue THIS latest request from where it was interrupted")
		resumption.should.not.containEql("please reassess the task context")
	})

	it("keeps the plain interrupted wording when there is no request anchor", () => {
		const [resumption] = formatResponse.taskResumption("act", "1 minute ago", "/workspace", false, undefined, false, false)

		resumption.should.containEql("retry the last step before interruption")
		resumption.should.not.containEql("<user_message>")
	})

	it("keeps the active request anchor alongside new resume-box instructions", () => {
		const [resumption, response] = formatResponse.taskResumption(
			"act",
			"1 minute ago",
			"/workspace",
			false,
			"new typed instruction",
			false,
			true,
			"implement verbose mode",
		)

		resumption.should.containEql("<user_message>\nimplement verbose mode\n</user_message>")
		response.should.containEql("<user_message>\nnew typed instruction\n</user_message>")
	})
})
