import assert from "node:assert/strict"
import { EventEmitter } from "events"
import { describe, it } from "mocha"
import { orchestrateCommandExecution } from "../CommandOrchestrator"
import type {
	CommandExecutorCallbacks,
	ITerminalManager,
	ITerminalProcess,
	TerminalCompletionDetails,
	TerminalProcessEvents,
	TerminalProcessResultPromise,
} from "../types"

class SilentProcess extends EventEmitter<TerminalProcessEvents> implements ITerminalProcess {
	isHot = false
	waitForShellIntegration = false
	private readonly promise: Promise<void>
	private resolvePromise!: () => void
	private rejectPromise!: (error: Error) => void

	constructor() {
		super()
		this.promise = new Promise<void>((resolve, reject) => {
			this.resolvePromise = resolve
			this.rejectPromise = reject
		})
	}

	continue(): void {
		this.emit("continue")
		this.resolvePromise()
	}

	getUnretrievedOutput(): string {
		return ""
	}

	getCompletionDetails(): TerminalCompletionDetails {
		return {}
	}

	/** Only used to satisfy the interface; never called in the stall test. */
	fail(error: Error): void {
		this.emit("error", error)
		this.rejectPromise(error)
	}

	asResultPromise(): TerminalProcessResultPromise {
		const withPromise = this as unknown as SilentProcess & Partial<TerminalProcessResultPromise>
		withPromise.then = this.promise.then.bind(this.promise)
		withPromise.catch = this.promise.catch.bind(this.promise)
		withPromise.finally = this.promise.finally.bind(this.promise)
		return withPromise as TerminalProcessResultPromise
	}
}

const callbacks = (): CommandExecutorCallbacks => ({
	say: async () => undefined,
	ask: async () => ({ response: "messageResponse" }),
	updateBackgroundCommandState: () => {},
	updateClineMessage: async () => {},
	getClineMessages: () => [],
	addToUserMessageContent: () => {},
})

const terminalManager = (): ITerminalManager =>
	({
		processOutput: (lines: string[]) => lines.join("\n"),
	}) as ITerminalManager

describe("CommandOrchestrator completion stall recovery", () => {
	it("returns instead of hanging when the terminal never reports completion", async () => {
		// Regression: shell integration dropped the exit event, the command had
		// already returned to the prompt, and the whole turn stayed on
		// "Command still running · you can proceed" (~200s, then cancel).
		const process = new SilentProcess()

		const result = await orchestrateCommandExecution(process.asResultPromise(), terminalManager(), callbacks(), {
			command: "git pull --rebase origin main",
			completionStallRecoveryMs: 40,
			suppressUserInteraction: true,
		})

		assert.equal(result.completed, false, "an unreported command must not claim completion")
		assert.match(String(result.result), /stopped reporting progress/, "the agent gets an actionable result")
	})

	it("still reports completion normally when the exit event arrives", async () => {
		const process = new SilentProcess()

		const running = orchestrateCommandExecution(process.asResultPromise(), terminalManager(), callbacks(), {
			command: "echo hi",
			completionStallRecoveryMs: 5_000,
			suppressUserInteraction: true,
		})

		process.emit("line", "hi")
		process.emit("completed", { exitCode: 0, signal: null })
		process.continue()

		const result = await running
		assert.equal(result.completed, true, "a real completion must not be treated as a stall")
		assert.doesNotMatch(String(result.result), /stopped reporting progress/)
	})
})
