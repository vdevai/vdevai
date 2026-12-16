import type { ClineMessage } from "@shared/ExtensionMessage"
import { describe, it } from "mocha"
import "should"
import { getTaskResumeContext } from "../getTaskResumeContext"

const createMessage = (overrides: Partial<ClineMessage>): ClineMessage => ({
	ts: 1,
	type: "say",
	...overrides,
})

describe("getTaskResumeContext", () => {
	it("anchors the follow-up that was interrupted after a completed task", () => {
		const context = getTaskResumeContext([
			createMessage({ say: "task", text: "original task" }),
			createMessage({ say: "completion_result", text: "Done" }),
			createMessage({ type: "ask", ask: "completion_result" }),
			createMessage({ say: "user_feedback", text: "implement verbose mode" }),
			// Resume removes the unfinished request; checkpoint is now the last row.
			createMessage({ say: "checkpoint_created" }),
		])

		context.hasCompletedWork.should.equal(true)
		context.latestRequestIsActive.should.equal(true)
		context.latestUserRequest!.should.equal("implement verbose mode")
	})

	it("anchors the latest request of an interrupted task with no completion", () => {
		const context = getTaskResumeContext([
			createMessage({ say: "task", text: "original task" }),
			createMessage({ say: "user_feedback", text: "newer instruction" }),
			createMessage({ say: "api_req_started", text: "{}" }),
		])

		context.hasCompletedWork.should.equal(false)
		context.latestRequestIsActive.should.equal(true)
		context.latestUserRequest!.should.equal("newer instruction")
	})

	it("does not treat a request completed afterwards as still active", () => {
		const context = getTaskResumeContext([
			createMessage({ say: "completion_result", text: "first done" }),
			createMessage({ say: "user_feedback", text: "follow-up" }),
			createMessage({ say: "completion_result", text: "follow-up done" }),
		])

		context.hasCompletedWork.should.equal(true)
		context.latestRequestIsActive.should.equal(false)
		;(context.latestUserRequest === undefined).should.equal(true)
	})

	it("ignores streamed partial completion rows", () => {
		const context = getTaskResumeContext([
			createMessage({ say: "completion_result", text: "partial", partial: true }),
			createMessage({ say: "user_feedback", text: "continue" }),
		])

		context.hasCompletedWork.should.equal(false)
		context.latestUserRequest!.should.equal("continue")
	})

	it("ignores empty feedback rows", () => {
		const context = getTaskResumeContext([
			createMessage({ say: "completion_result", text: "Done" }),
			createMessage({ say: "user_feedback", text: "   " }),
		])

		context.hasCompletedWork.should.equal(true)
		context.latestRequestIsActive.should.equal(false)
		;(context.latestUserRequest === undefined).should.equal(true)
	})

	it("caps very long request anchors", () => {
		const longRequest = "x".repeat(9_000)
		const context = getTaskResumeContext([createMessage({ say: "user_feedback", text: longRequest })])

		context.latestUserRequest!.length.should.be.below(longRequest.length)
		context.latestUserRequest!.should.containEql("[truncated; the full request is in the conversation history]")
	})

	it("treats an outstanding completion ask as completed work", () => {
		const context = getTaskResumeContext([
			createMessage({ say: "task", text: "task" }),
			createMessage({ type: "ask", ask: "completion_result" }),
		])

		context.hasCompletedWork.should.equal(true)
		context.latestRequestIsActive.should.equal(false)
	})
})
