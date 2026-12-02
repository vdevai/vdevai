import assert from "node:assert/strict"
import { afterEach, beforeEach, describe, it } from "mocha"
import * as sinon from "sinon"
import type * as vscode from "vscode"
import { VscodeTerminalProcess } from "@/hosts/vscode/terminal/VscodeTerminalProcess"
import { OUTPUT_SETTLE_COMPLETION_MS } from "@/integrations/terminal/constants"

declare module "vscode" {
	interface Terminal {
		shellIntegration?: {
			cwd?: vscode.Uri
			executeCommand?: (command: string) => {
				read: () => AsyncIterable<string>
			}
		}
	}
}

type FakeStream = AsyncIterable<string>

function fakeTerminal(stream: FakeStream): vscode.Terminal {
	return {
		shellIntegration: {
			executeCommand: () => ({ read: () => stream }),
		},
		sendText: () => {},
	} as unknown as vscode.Terminal
}

describe("VscodeTerminalProcess completion recovery", () => {
	let process: VscodeTerminalProcess
	let sandbox: sinon.SinonSandbox

	beforeEach(() => {
		sandbox = sinon.createSandbox({ useFakeTimers: true })
		process = new VscodeTerminalProcess()
	})

	afterEach(() => {
		process.removeAllListeners()
		sandbox.restore()
	})

	it("finishes when the shell integration stream stays open after output", async () => {
		// VS Code can leave execution.read() pending after the command has
		// already returned to the prompt. There is no end marker and, on some
		// remote transports, no onDidEnd event either. The command used to sit
		// on "VdevAI is on it" until the 120s orchestrator watchdog.
		const never = new Promise<IteratorResult<string>>(() => {})
		const stream: FakeStream = {
			async *[Symbol.asyncIterator]() {
				yield "echo hi\n"
				yield "hi\n"
				await never
			},
		}
		const terminal = fakeTerminal(stream)
		const emitSpy = sandbox.spy(process, "emit")

		const runPromise = process.run(terminal, "echo hi")
		await sandbox.clock.tickAsync(OUTPUT_SETTLE_COMPLETION_MS)
		await runPromise

		assert.equal(
			(emitSpy as sinon.SinonSpy).getCalls().some((call) => call.args[0] === "completed"),
			true,
			"finished command must emit completed",
		)
		assert.equal(
			(emitSpy as sinon.SinonSpy).getCalls().some((call) => call.args[0] === "continue"),
			true,
			"finished command must release the process promise",
		)
	})

	it("emits an error instead of hanging when the command stream throws", async () => {
		const stream: FakeStream = {
			async *[Symbol.asyncIterator]() {
				throw new Error("terminal stream failed")
			},
		}
		const terminal = fakeTerminal(stream)
		const emitSpy = sandbox.spy(process, "emit")
		process.once("error", () => {})

		await process.run(terminal, "echo hi")

		const errorCall = (emitSpy as sinon.SinonSpy).getCalls().find((call) => call.args[0] === "error")
		assert.ok(errorCall, "expected the terminal process to emit an error")
		assert.equal((errorCall.args[1] as Error).message, "terminal stream failed")
	})
})
