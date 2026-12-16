/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

type Msg = { ts?: number; say?: string; ask?: string; text?: string; partial?: boolean; commandCompleted?: boolean }

const mocks = vi.hoisted(() => ({
	messages: [] as Msg[],
}))

vi.mock("@/context/ExtensionStateContext", () => ({
	useExtensionState: () => ({ clineMessages: mocks.messages, useAutoCondense: false }),
}))

vi.mock("@/custom/cloud/CloudHudBar", () => ({ CloudHudBar: () => null }))
vi.mock("@/custom/pool/PoolActivityStrip", () => ({ PoolActivityStrip: () => null }))

import { MissionHud } from "../MissionHud"

describe("MissionHud task state", () => {
	beforeEach(() => {
		mocks.messages = []
	})

	it("stays complete when a background command keeps printing after the result", () => {
		// Regression: `attempt_completion` ran `npm run dev`, whose `command_output`
		// ask arrived after the completion result. The HUD flipped from DONE to
		// "Waiting for your input" while the server was still starting.
		mocks.messages = [
			{ say: "task", text: "analyze the urls" },
			{ say: "command", text: "npm run dev" },
			{ say: "completion_result", text: "Checked only — no code changed." },
			{ ask: "command_output", text: "▲ Next.js 16.4.0\n- Local: http://localhost:3001", partial: true },
		]

		render(<MissionHud poolActive={true} />)

		expect(screen.getByText("All done — task complete")).toBeInTheDocument()
		expect(screen.queryByText("Waiting for your input")).not.toBeInTheDocument()
	})

	it("says a command is running instead of waiting for the user", () => {
		mocks.messages = [
			{ say: "task", text: "run the dev server" },
			{ say: "command", text: "npm run dev" },
			{ ask: "command_output", text: "starting…", partial: true },
		]

		render(<MissionHud poolActive={true} />)

		expect(screen.getByText("Running a command")).toBeInTheDocument()
		expect(screen.getByText(/Command still running/i)).toBeInTheDocument()
		expect(screen.queryByText("Waiting for your input")).not.toBeInTheDocument()
	})

	it("still waits for the user on a command approval ask", () => {
		mocks.messages = [
			{ say: "task", text: "run the dev server" },
			{ ask: "command", text: "npm run dev" },
		]

		render(<MissionHud poolActive={true} />)

		expect(screen.getByText("Waiting for your input")).toBeInTheDocument()
	})

	it("reports done for the completion ask", () => {
		mocks.messages = [
			{ say: "task", text: "analyze" },
			{ say: "completion_result", text: "All done." },
			{ ask: "completion_result", text: "" },
		]

		render(<MissionHud poolActive={true} />)

		expect(screen.getByText("All done — task complete")).toBeInTheDocument()
	})

	it("says condensing while the summarizer runs, not the old step", () => {
		// Regression: the summary payload mentions read_file/write_to_file, so the
		// generic text sniffing showed "Reading app/…" during compaction.
		mocks.messages = [
			{ say: "task", text: "refactor the pricing CTA" },
			{ say: "tool", text: JSON.stringify({ tool: "read_file", path: "app/components/HomePageClient.tsx" }) },
			{
				say: "tool",
				text: JSON.stringify({
					tool: "summarizeTask",
					content: "The agent read app/components/HomePageClient.tsx and executed write_to_file on lib/plans.ts",
				}),
			},
		]

		render(<MissionHud poolActive={true} />)

		expect(screen.getByText("Condensing the conversation")).toBeInTheDocument()
		expect(screen.queryByText(/Reading /)).not.toBeInTheDocument()
		expect(screen.getByText("COMPACT status")).toBeInTheDocument()
	})

	it("does not say wrapping up on a new follow-up turn after completion", () => {
		// Regression: api_req_started embeds the formatted request, which contains
		// the previous "[attempt_completion] Result: Done" tool result.
		mocks.messages = [
			{ say: "task", text: "analyze the urls" },
			{ say: "completion_result", text: "Checked only — no code changed." },
			{ ask: "completion_result", text: "" },
			{ say: "user_feedback", text: "now implement the two buttons" },
			{
				say: "api_req_started",
				text: JSON.stringify({
					request:
						"[attempt_completion] Result: Done\n\nThe user has provided feedback on the results.\n\nnow implement the two buttons",
				}),
			},
		]

		render(<MissionHud poolActive={true} />)

		expect(screen.queryByText("Wrapping up")).not.toBeInTheDocument()
		expect(screen.getByText(/Waiting for /)).toBeInTheDocument()
	})

	it("does not carry a previous turn's cancellation into a fresh task", () => {
		mocks.messages = [
			{ say: "task", text: "old task" },
			{ say: "task_cancelled", text: "Task cancelled" },
			{ say: "task", text: "new task" },
		]

		render(<MissionHud poolActive={true} />)

		expect(screen.queryByText("Task stopped")).not.toBeInTheDocument()
		expect(screen.queryByText("Resume to continue")).not.toBeInTheDocument()
	})

	it("shows STOP and a resume hint for the current cancellation", () => {
		mocks.messages = [
			{ say: "task", text: "cancel me" },
			{
				say: "api_req_started",
				text: JSON.stringify({ request: "…", cost: 0, cancelReason: "user_cancelled" }),
			},
		]

		render(<MissionHud poolActive={true} />)

		expect(screen.getByText("Task stopped")).toBeInTheDocument()
		expect(screen.getByText("Resume to continue")).toBeInTheDocument()
		expect(screen.getByText("STOP status")).toBeInTheDocument()
	})

	it("does not call a normal tool turn 'Task stopped' when its text says cancel", () => {
		// Regression: the old heuristic regex-scanned the last message text, so a
		// read_file payload (or the api_req_started request body) containing the
		// word "cancelled" flipped the HUD to STOP mid-turn.
		mocks.messages = [
			{ say: "task", text: "audit the cancel flow" },
			{
				say: "tool",
				text: JSON.stringify({
					tool: "readFile",
					path: "src/core/task/index.ts",
					content: 'await abortStream("user_cancelled")\n// task cancelled by user',
				}),
			},
		]

		render(<MissionHud poolActive={true} />)

		expect(screen.queryByText("Task stopped")).not.toBeInTheDocument()
		expect(screen.queryByText("Resume to continue")).not.toBeInTheDocument()
		expect(screen.getByText("Processing the result")).toBeInTheDocument()
	})

	it("never claims stopped while an API request is streaming", () => {
		mocks.messages = [
			{ say: "task", text: "fix the abort path" },
			{
				say: "api_req_started",
				text: JSON.stringify({ request: "… reverted cancelled edits …" }),
			},
		]

		render(<MissionHud poolActive={true} />)

		expect(screen.queryByText("Task stopped")).not.toBeInTheDocument()
		expect(screen.getByText(/Waiting for /)).toBeInTheDocument()
	})

	it("only promises 'you can proceed' when the Proceed button exists", () => {
		// A bare `command` row with no exit status means the agent is still
		// waiting for the shell, so there is nothing for the user to proceed with.
		mocks.messages = [
			{ say: "task", text: "run the migration" },
			{ say: "command", text: "git pull --rebase origin main", commandCompleted: false },
		]

		render(<MissionHud poolActive={true} />)

		expect(screen.getByText("Running a command")).toBeInTheDocument()
		expect(screen.queryByText(/you can proceed/i)).not.toBeInTheDocument()
	})

	it("keeps the proceed hint for a pending command_output ask", () => {
		mocks.messages = [
			{ say: "task", text: "run the dev server" },
			{ ask: "command_output", text: "listening on :3000", partial: true },
		]

		render(<MissionHud poolActive={true} />)

		expect(screen.getByText(/you can proceed/i)).toBeInTheDocument()
	})

	it("stops counting once the request has failed", () => {
		// Regression: `cost` is only written on success, so a failed request left
		// the HUD on "Waiting for the AI model · 207s" forever even though the
		// error row and Retry button were already visible.
		mocks.messages = [
			{ say: "task", text: "strip the blog thumbnails" },
			{
				say: "api_req_started",
				text: JSON.stringify({ request: "…", streamingFailedMessage: "Your 10 free VdevAI Credits are used up." }),
			},
		]

		render(<MissionHud poolActive={true} />)

		expect(screen.queryByText(/Waiting for /)).not.toBeInTheDocument()
		expect(screen.getByText(/Idle — nothing running/)).toBeInTheDocument()
	})

	it("shows the upgrade state when Cloud credits are spent", () => {
		mocks.messages = [
			{ say: "task", text: "strip the blog thumbnails" },
			{ say: "api_req_started", text: JSON.stringify({ request: "…", cost: 0 }) },
			{
				say: "error_retry",
				text: JSON.stringify({
					attempt: 3,
					maxAttempts: 3,
					delaySeconds: 0,
					failed: true,
					nonRetryable: true,
					errorMessage:
						"Your 10 free VdevAI Credits are used up. Upgrade to Pro ($7.99/mo for 1,000 VdevAI Credits + DEEP mode) or connect your own BYOK key.",
				}),
			},
		]

		render(<MissionHud poolActive={true} />)

		expect(screen.getByText("Free credits used up")).toBeInTheDocument()
		expect(screen.getByText("Upgrade to Pro or switch to your own keys")).toBeInTheDocument()
		expect(screen.queryByText(/Retrying the request/)).not.toBeInTheDocument()
		expect(screen.getByText("LIMIT status")).toBeInTheDocument()
	})

	it("labels a non-retryable failure without claiming retries were exhausted", () => {
		mocks.messages = [
			{ say: "task", text: "do the thing" },
			{ say: "api_req_started", text: JSON.stringify({ request: "…", cost: 0 }) },
			{
				say: "error_retry",
				text: JSON.stringify({
					attempt: 3,
					maxAttempts: 3,
					delaySeconds: 0,
					failed: true,
					nonRetryable: true,
					errorMessage: "This request is too large for the model.",
				}),
			},
		]

		render(<MissionHud poolActive={true} />)

		expect(screen.getByText("Request failed — pick an option")).toBeInTheDocument()
	})
})
