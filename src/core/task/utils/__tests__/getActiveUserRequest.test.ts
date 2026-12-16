import type { ClineMessage } from "@shared/ExtensionMessage"
import { describe, it } from "mocha"
import "should"
import { formatActiveUserRequestAnchor, getActiveUserRequest } from "../getActiveUserRequest"

const userMessage = (...texts: string[]) => ({
	role: "user",
	content: texts.map((text) => ({ type: "text", text })),
})

const assistantMessage = (text: string) => ({
	role: "assistant",
	content: [{ type: "text", text }],
})

const completionResult = (feedback?: string) =>
	userMessage("[attempt_completion] Result: Done", ...(feedback ? [`<feedback>\n${feedback}\n</feedback>`] : []))

const createMessage = (overrides: Partial<ClineMessage>): ClineMessage => ({
	ts: 1,
	type: "say",
	...overrides,
})

describe("getActiveUserRequest", () => {
	it("returns the initial task while it is still in progress", () => {
		const active = getActiveUserRequest({
			apiHistory: [userMessage("<task>\nadd the two buttons\n</task>"), assistantMessage("working")],
		})

		active.request!.should.equal("add the two buttons")
		active.continuations.should.eql([])
		active.completedRequests.should.eql([])
	})

	it("switches the active request to a follow-up sent after a completion", () => {
		const active = getActiveUserRequest({
			apiHistory: [
				userMessage("<task>\nfix the two bugs\n</task>"),
				assistantMessage("done"),
				completionResult("now implement the three buttons"),
			],
		})

		active.request!.should.equal("now implement the three buttons")
		active.completedRequests.should.eql(["fix the two bugs"])
	})

	it("treats mid-task answers as part of the current request, not a new one", () => {
		const active = getActiveUserRequest({
			apiHistory: [
				userMessage("<task>\nrefactor the pricing page\n</task>"),
				assistantMessage("which file?"),
				userMessage("<answer>\napp/pricing/page.tsx\n</answer>"),
				assistantMessage("thanks"),
			],
		})

		active.request!.should.equal("refactor the pricing page")
		active.continuations.should.eql(["app/pricing/page.tsx"])
		active.completedRequests.should.eql([])
	})

	it("treats an interrupted turn as still part of the current request", () => {
		const active = getActiveUserRequest({
			apiHistory: [userMessage("<task>\nwire the cloud HUD\n</task>"), assistantMessage("Response interrupted by user")],
		})

		active.request!.should.equal("wire the cloud HUD")
		active.completedRequests.should.eql([])
	})

	it("keeps tool-denial feedback as a continuation instead of a new request", () => {
		const active = getActiveUserRequest({
			apiHistory: [
				userMessage("<task>\nclean the build output\n</task>"),
				assistantMessage("rm -rf dist"),
				userMessage("The user provided the following feedback:\n<feedback>\ndo not delete dist\n</feedback>"),
			],
		})

		active.request!.should.equal("clean the build output")
		active.continuations.should.eql(["do not delete dist"])
		active.completedRequests.should.eql([])
	})

	it("keeps resume-box instructions attached to the active follow-up", () => {
		const active = getActiveUserRequest({
			apiHistory: [
				userMessage("<task>\nfix the docs\n</task>"),
				assistantMessage("done"),
				completionResult("add the three examples"),
				userMessage("[TASK RESUMPTION] interrupted\n\n<user_message>\nuse the CLI naming\n</user_message>"),
			],
		})

		active.request!.should.equal("add the three examples")
		active.continuations.should.eql(["use the CLI naming"])
		active.completedRequests.should.eql(["fix the docs"])
	})

	it("returns no active request once the latest request completed", () => {
		const active = getActiveUserRequest({
			apiHistory: [userMessage("<task>\nfix the docs\n</task>"), completionResult()],
		})

		;(active.request === undefined).should.equal(true)
		active.completedRequests.should.eql(["fix the docs"])
	})

	it("falls back to the persisted UI rows", () => {
		const active = getActiveUserRequest({
			clineMessages: [
				createMessage({ say: "task", text: "old task" }),
				createMessage({ say: "completion_result", text: "done" }),
				createMessage({ type: "ask", ask: "completion_result" }),
				createMessage({ say: "user_feedback", text: "new task one\nnew task two" }),
			],
		})

		active.request!.should.equal("new task one\nnew task two")
		active.completedRequests.should.eql(["old task"])
	})

	it("caps very long request anchors", () => {
		const longRequest = "x".repeat(9_000)
		const active = getActiveUserRequest({ apiHistory: [userMessage(`<task>\n${longRequest}\n</task>`)] })

		active.request!.length.should.be.below(longRequest.length)
		active.request!.should.containEql("[truncated; the full request is in the conversation history]")
	})

	it("renders an anchor that outranks the summary", () => {
		const anchor = formatActiveUserRequestAnchor({
			request: "do the three new tasks",
			continuations: ["use the CLI naming"],
			completedRequests: ["do the two old tasks"],
		})

		anchor.should.containEql("ACTIVE USER REQUEST")
		anchor.should.containEql("<user_message>\ndo the three new tasks\n</user_message>")
		anchor.should.containEql("use the CLI naming")
		anchor.should.containEql("THIS block wins")
		anchor.should.containEql("do the two old tasks")
	})
})
