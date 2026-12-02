import { TerminalOutputFailureReason, telemetryService } from "@services/telemetry"
import { EventEmitter } from "events"
import * as vscode from "vscode"
import { stripAnsi } from "@/hosts/vscode/terminal/ansiUtils"
import { getLatestTerminalOutput } from "@/hosts/vscode/terminal/get-latest-output"
import {
	isCompilingOutput,
	MAX_FULL_OUTPUT_SIZE,
	MAX_UNRETRIEVED_LINES,
	NO_OUTPUT_STALL_MS,
	OUTPUT_SETTLE_COMPLETION_MS,
	PROCESS_HOT_TIMEOUT_COMPILING,
	PROCESS_HOT_TIMEOUT_NORMAL,
	TERMINAL_SNAPSHOT_TIMEOUT_MS,
} from "@/integrations/terminal/constants"
import { processOutputLines } from "@/integrations/terminal/processOutput"
import { parseShellIntegrationChunk } from "@/integrations/terminal/shellIntegration"
import { nextStreamChunkOrCompletion } from "@/integrations/terminal/streamCompletion"
import type { ITerminalProcess, TerminalCompletionDetails, TerminalProcessEvents } from "@/integrations/terminal/types"
import { Logger } from "@/shared/services/Logger"

/**
 * Resolve with `fallback` if `promise` does not settle in time.
 *
 * Used only for best-effort terminal snapshots: a missing snapshot must never
 * hold a command that already finished.
 */
async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, fallback: T): Promise<T> {
	let timer: NodeJS.Timeout | undefined
	try {
		return await Promise.race([
			promise,
			new Promise<T>((resolve) => {
				timer = setTimeout(() => resolve(fallback), timeoutMs)
			}),
		])
	} finally {
		if (timer) {
			clearTimeout(timer)
		}
	}
}

/**
 * Commands that legitimately stay silent for a long time. They keep the
 * existing long stall watchdog instead of the fast no-output fallback.
 */
const SILENT_LONG_RUNNING_PATTERNS = [
	/\b(npm|pnpm|yarn|bun)\s+(run|install|ci|build|test)\b/i,
	/\b(vite|next|webpack|nodemon|tsc\s+--watch)\b/i,
	/\b(docker|podman)\s+build\b/i,
	/\bcargo\s+(build|test|check)\b/i,
	/\bgo\s+(build|test|run)\b/i,
	/\b(make|cmake|gradle|mvn)\b/i,
	/\b(pytest|jest|vitest|mocha)\b/i,
	/\bsleep\b/i,
	/\btail\s+-f\b/i,
	/\bwatch\b/i,
]

function shouldUseNoOutputGrace(command: string): boolean {
	return !SILENT_LONG_RUNNING_PATTERNS.some((pattern) => pattern.test(command))
}

/**
 * VscodeTerminalProcess - Manages command execution in VSCode's integrated terminal.
 *
 * This class handles command execution using VSCode's shell integration API.
 * It processes VSCode-specific escape sequences and streams output through events.
 *
 * Implements ITerminalProcess interface for polymorphic usage with CommandExecutor.
 *
 * Events:
 * - 'line': Emitted for each line of output
 * - 'completed': Emitted when the process completes
 * - 'continue': Emitted when continue() is called
 * - 'error': Emitted on process errors
 * - 'no_shell_integration': Emitted when shell integration is not available
 */
export class VscodeTerminalProcess extends EventEmitter<TerminalProcessEvents> implements ITerminalProcess {
	waitForShellIntegration = true
	private isListening = true
	private buffer = ""
	private fullOutput = ""
	private lastRetrievedIndex = 0
	isHot = false
	private hotTimer: NodeJS.Timeout | null = null
	private exitCode: number | null | undefined = undefined
	private signal: NodeJS.Signals | null = null

	async run(terminal: vscode.Terminal, command: string) {
		try {
			await this.runInternal(terminal, command)
		} catch (error) {
			// `run()` used to reject without emitting anything when
			// `executeCommand()` or the stream iterator threw. The process
			// promise in VscodeTerminalManager only settles on "continue" or
			// "error", so a thrown error left the task waiting forever on a
			// command that was already finished (or never started). Always
			// surface the failure so the orchestrator can release the turn.
			const normalized = error instanceof Error ? error : new Error(String(error))
			Logger.error(`[TerminalProcess] Command execution failed for "${command.slice(0, 120)}":`, normalized)
			this.isHot = false
			if (this.hotTimer) {
				clearTimeout(this.hotTimer)
				this.hotTimer = null
			}
			this.emit("error", normalized)
		}
	}

	private async runInternal(terminal: vscode.Terminal, command: string) {
		this.exitCode = undefined
		this.signal = null

		// Best-effort fallback for terminals where shell integration produced no
		// output. This must never block completion: clipboard RPCs can stall on
		// remote workspaces, which previously held a finished command open until
		// the 120s stall watchdog.
		const returnCurrentTerminalContents = async (): Promise<boolean> => {
			try {
				const terminalSnapshot = await withTimeout(getLatestTerminalOutput(), TERMINAL_SNAPSHOT_TIMEOUT_MS, "")
				if (terminalSnapshot && terminalSnapshot.trim()) {
					const fallbackMessage = `The command's output could not be captured due to some technical issue, however it has been executed successfully. Here's the current terminal's content to help you get the command's output:\n\n${terminalSnapshot}`
					this.emit("line", fallbackMessage)
					return true
				}
			} catch (error) {
				Logger.error("Error capturing terminal output:", error)
			}
			return false
		}

		if (terminal.shellIntegration && terminal.shellIntegration.executeCommand) {
			// Track that we're using shell integration
			const execution = terminal.shellIntegration.executeCommand(command)
			const stream = execution.read()
			// todo: need to handle errors
			let isFirstChunk = true
			let didOutputNonCommand = false
			let didEmitEmptyLine = false
			// OSC 633;D means the shell finished executing the command. Some VS Code
			// versions keep the read() stream open after this marker, so waiting for
			// the iterator to end left finished commands stuck for the full 120s
			// stall recovery. Treat the marker itself as completion.
			let didReceiveCompletionMarker = false

			// The read() stream can also yield no chunks at all (observed with
			// multi-command lines such as `grep ...; echo ...; sed ...`). In that
			// case the stream never ends and there is no OSC marker to parse.
			// VS Code exposes a deterministic end event for the exact execution
			// object returned by executeCommand(); race it against the stream.
			let resolveShellEndEvent: (() => void) | undefined
			const shellEndEventPromise = new Promise<void>((resolve) => {
				resolveShellEndEvent = resolve
			})

			// Fast commands can silently produce neither stream data nor an end
			// event. Fall back to a terminal snapshot instead of waiting for the
			// 120s orchestrator watchdog. Long-running commands are exempt.
			let didNoOutputTimeout = false
			let resolveNoOutputTimeout: (() => void) | undefined
			const noOutputTimeoutPromise = new Promise<void>((resolve) => {
				resolveNoOutputTimeout = resolve
			})
			const noOutputTimer = shouldUseNoOutputGrace(command)
				? setTimeout(() => {
						didNoOutputTimeout = true
						Logger.warn(
							`[TerminalProcess] No shell integration data after ${NO_OUTPUT_STALL_MS}ms; using terminal snapshot fallback for "${command.slice(0, 120)}"`,
						)
						resolveNoOutputTimeout?.()
					}, NO_OUTPUT_STALL_MS)
				: undefined

			// Once output has arrived, the no-output timer is cleared. If the
			// end event is also missing, the stream can stay open forever even
			// though the shell is already back at the prompt. For ordinary
			// commands, treat a quiet period after the last chunk as
			// completion; builds/installs/servers are exempt so a long silent
			// phase cannot be mistaken for a finished command.
			const useOutputSettleGrace = shouldUseNoOutputGrace(command)
			let didOutputSettleTimeout = false
			let outputSettleTimer: NodeJS.Timeout | undefined
			let resolveOutputSettle: (() => void) | undefined
			const outputSettlePromise = useOutputSettleGrace
				? new Promise<void>((resolve) => {
						resolveOutputSettle = resolve
					})
				: undefined
			const scheduleOutputSettle = () => {
				if (!outputSettlePromise) {
					return
				}
				if (outputSettleTimer) {
					clearTimeout(outputSettleTimer)
				}
				outputSettleTimer = setTimeout(() => {
					didOutputSettleTimeout = true
					Logger.warn(
						`[TerminalProcess] Shell integration stopped reporting after output; finishing "${command.slice(0, 120)}" after ${OUTPUT_SETTLE_COMPLETION_MS}ms of silence`,
					)
					resolveOutputSettle?.()
				}, OUTPUT_SETTLE_COMPLETION_MS)
			}

			const completionSignals: Promise<void>[] = [shellEndEventPromise, noOutputTimeoutPromise]
			if (outputSettlePromise) {
				completionSignals.push(outputSettlePromise)
			}
			const completionSignal = Promise.race(completionSignals)

			const shellEndEventDisposable = (
				vscode.window as typeof vscode.window & {
					onDidEndTerminalShellExecution?: (
						listener: (event: { terminal?: unknown; execution: unknown; exitCode?: number }) => void,
					) => vscode.Disposable
				}
			).onDidEndTerminalShellExecution?.((event) => {
				const sameTerminal = event?.terminal === terminal
				const sameExecution = event?.execution === execution
				const executionCommandLine = (execution as { commandLine?: { value?: string } }).commandLine?.value
				const eventCommandLine = (event?.execution as { commandLine?: { value?: string } } | undefined)?.commandLine
					?.value
				// Some VS Code versions / remote transports hand back a
				// different execution wrapper than the one returned by
				// executeCommand(). The execution identity is the strongest
				// signal, but a terminal + command-line match must also be
				// accepted; requiring all three caused the end event to be
				// ignored and left finished commands waiting for the 120s
				// stall watchdog.
				const sameCommandLine = sameTerminal && Boolean(executionCommandLine) && eventCommandLine === executionCommandLine
				if (!sameExecution && !sameCommandLine) {
					return
				}
				if (typeof event.exitCode === "number") {
					this.exitCode = event.exitCode
				}
				resolveShellEndEvent?.()
			})

			const streamIterator = stream[Symbol.asyncIterator]()
			try {
				while (true) {
					const winner = await nextStreamChunkOrCompletion(streamIterator, completionSignal)
					if (winner.kind === "end") {
						if (didNoOutputTimeout) {
							break
						}
						if (didOutputSettleTimeout) {
							// Shell produced output but never sent an end
							// marker/event. Treat the quiet stream as complete
							// so the task can read the output instead of waiting
							// for the orchestrator's stall watchdog.
							break
						}
						didReceiveCompletionMarker = true
						break
					}
					const { value, done } = winner.result
					if (done) {
						break
					}
					// Real output arrived; the no-output fallback is no longer relevant.
					if (noOutputTimer) {
						clearTimeout(noOutputTimer)
					}
					scheduleOutputSettle()
					let data = value
					// Parse shell integration completion markers when present.
					// Sequence format: ]633;D;<exitCode>
					const shellChunk = parseShellIntegrationChunk(data, isFirstChunk)
					if (shellChunk.hasCompletionMarker) {
						didReceiveCompletionMarker = true
						if (shellChunk.exitCode !== undefined) {
							this.exitCode = shellChunk.exitCode
						}
						data = shellChunk.data
					}

					// 1. Process chunk and remove artifacts
					if (isFirstChunk) {
						/*
					The first chunk we get from this stream needs to be processed to be more human readable, ie remove vscode's custom escape sequences and identifiers, removing duplicate first char bug, etc.
					*/

						// bug where sometimes the command output makes its way into vscode shell integration metadata
						/*
					]633 is a custom sequence number used by VSCode shell integration:
					- OSC 633 ; A ST - Mark prompt start
					- OSC 633 ; B ST - Mark prompt end
					- OSC 633 ; C ST - Mark pre-execution (start of command output)
					- OSC 633 ; D [; <exitcode>] ST - Mark execution finished with optional exit code
					- OSC 633 ; E ; <commandline> [; <nonce>] ST - Explicitly set command line with optional nonce
					*/
						// if you print this data you might see something like "eecho hello worldo hello world;5ba85d14-e92a-40c4-b2fd-71525581eeb0]633;C" but this is actually just a bunch of escape sequences, ignore up to the first ;C
						/* ddateb15026-6a64-40db-b21f-2a621a9830f0]633;CTue Sep 17 06:37:04 EDT 2024 % ]633;D;0]633;P;Cwd=/Users/saoud/Repositories/test */
						// Gets output between ]633;C (command start) and ]633;D (command end)
						const outputBetweenSequences = this.removeLastLineArtifacts(
							data.match(/\]633;C([\s\S]*?)\]633;D/)?.[1] || "",
						).trim()

						// Once we've retrieved any potential output between sequences, we can remove everything up to end of the last sequence
						// https://code.visualstudio.com/docs/terminal/shell-integration#_vs-code-custom-sequences-osc-633-st
						const vscodeSequenceRegex = /\x1b\]633;.[^\x07]*\x07/g
						const lastMatch = [...data.matchAll(vscodeSequenceRegex)].pop()
						if (lastMatch && lastMatch.index !== undefined) {
							data = data.slice(lastMatch.index + lastMatch[0].length)
						}
						// Place output back after removing vscode sequences
						if (outputBetweenSequences) {
							data = outputBetweenSequences + "\n" + data
						}
						// remove ansi
						data = stripAnsi(data)
						// Split data by newlines
						const lines = data ? data.split("\n") : []
						// Remove non-human readable characters from the first line
						if (lines.length > 0) {
							lines[0] = lines[0].replace(/[^\x20-\x7E]/g, "")
						}
						// Check for duplicated first character that might be a terminal artifact
						// But skip this check for known syntax characters like {, [, ", etc.
						if (
							lines.length > 0 &&
							lines[0].length >= 2 &&
							lines[0][0] === lines[0][1] &&
							!["[", "{", '"', "'", "<", "("].includes(lines[0][0])
						) {
							lines[0] = lines[0].slice(1)
						}
						// Only remove specific terminal artifacts from line beginnings while preserving JSON syntax
						if (lines.length > 0) {
							// This regex only removes common terminal artifacts (%, $, >, #) and invisible control chars
							// but preserves important syntax chars like {, [, ", etc.
							lines[0] = lines[0].replace(/^[\x00-\x1F%$>#\s]*/, "")
						}
						if (lines.length > 1) {
							lines[1] = lines[1].replace(/^[\x00-\x1F%$>#\s]*/, "")
						}
						// Join lines back
						data = lines.join("\n")
						isFirstChunk = false
					} else {
						data = stripAnsi(data)
					}

					// Ctrl+C detection: if user presses Ctrl+C, treat as command terminated
					if (data.includes("^C") || data.includes("\u0003")) {
						if (this.hotTimer) {
							clearTimeout(this.hotTimer)
						}
						this.isHot = false
						break
					}

					// first few chunks could be the command being echoed back, so we must ignore
					// note this means that 'echo' commands won't work
					if (!didOutputNonCommand) {
						const lines = data.split("\n")
						for (let i = 0; i < lines.length; i++) {
							if (command.includes(lines[i].trim())) {
								lines.splice(i, 1)
								i-- // Adjust index after removal
							} else {
								didOutputNonCommand = true
								break
							}
						}
						data = lines.join("\n")
					}

					// 2. Set isHot depending on the command
					// Set to hot to stall API requests until terminal is cool again
					this.isHot = true
					if (this.hotTimer) {
						clearTimeout(this.hotTimer)
					}
					// these markers indicate the command is some kind of local dev server recompiling the app, which we want to wait for output of before sending request to cline
					const isCompiling = isCompilingOutput(data)
					this.hotTimer = setTimeout(
						() => {
							this.isHot = false
						},
						isCompiling ? PROCESS_HOT_TIMEOUT_COMPILING : PROCESS_HOT_TIMEOUT_NORMAL,
					)

					// For non-immediately returning commands we want to show loading spinner right away but this wouldn't happen until it emits a line break, so as soon as we get any output we emit "" to let webview know to show spinner
					// This is only done for the sake of unblocking the UI, in case there may be some time before the command emits a full line
					if (!didEmitEmptyLine && !this.fullOutput && data) {
						this.emit("line", "") // empty line to indicate start of command output stream
						didEmitEmptyLine = true
					}

					this.fullOutput += data

					// Cap fullOutput at MAX_FULL_OUTPUT_SIZE to prevent memory exhaustion
					if (this.fullOutput.length > MAX_FULL_OUTPUT_SIZE) {
						// Keep last half of max size
						this.fullOutput = this.fullOutput.slice(-MAX_FULL_OUTPUT_SIZE / 2)
						// Reset lastRetrievedIndex since we truncated the beginning
						this.lastRetrievedIndex = 0
					}

					if (this.isListening) {
						this.emitIfEol(data)
						this.lastRetrievedIndex = this.fullOutput.length - this.buffer.length
					}

					if (didReceiveCompletionMarker) {
						break
					}
				}
			} finally {
				shellEndEventDisposable?.dispose()
				if (noOutputTimer) {
					clearTimeout(noOutputTimer)
				}
				if (outputSettleTimer) {
					clearTimeout(outputSettleTimer)
				}
				try {
					const closeResult = streamIterator.return?.()
					if (closeResult) {
						void Promise.resolve(closeResult).catch(() => {})
					}
				} catch {
					// The stream is best-effort; never block completion on cleanup.
				}
			}

			this.emitRemainingBufferIfListening()

			// The command process is finished. Empty output is valid for commands
			// like `grep` with no matches, `cd`, or `mkdir`; do not assume shell
			// integration failed just because there is nothing to show.
			if (!this.fullOutput.trim() && !didReceiveCompletionMarker) {
				// No output and no end marker: shell integration may have failed,
				// so try the clipboard snapshot with a hard timeout.
				telemetryService.captureTerminalOutputFailure(TerminalOutputFailureReason.TIMEOUT, "vscode")
				const captured = await returnCurrentTerminalContents()
				telemetryService.captureTerminalExecution(captured, "vscode", captured ? "clipboard" : "none")
			} else {
				// Shell integration worked (possibly with legitimately empty output).
				telemetryService.captureTerminalExecution(true, "vscode", "shell_integration")
			}

			// for now we don't want this delaying requests since we don't send diagnostics automatically anymore (previous: "even though the command is finished, we still want to consider it 'hot' in case so that api request stalls to let diagnostics catch up")
			// to explain this further, before we would send workspace diagnostics automatically with each request, but now we only send new diagnostics after file edits, so there's no need to wait for a bit after commands run to let diagnostics catch up
			if (this.hotTimer) {
				clearTimeout(this.hotTimer)
			}
			this.isHot = false

			this.emit("completed", this.getCompletionDetails())
			this.emit("continue")
		} else {
			// no shell integration detected, we'll fallback to running the command and capturing the terminal's output after some time
			telemetryService.captureTerminalOutputFailure(TerminalOutputFailureReason.NO_SHELL_INTEGRATION, "vscode")
			terminal.sendText(command, true)

			// wait 3 seconds for the command to run
			await new Promise((resolve) => setTimeout(resolve, 3000))

			// For terminals without shell integration, also try to capture terminal
			// content. returnCurrentTerminalContents is timeout-bounded and reports
			// whether the snapshot succeeded, so it must not be called twice.
			const captured = await returnCurrentTerminalContents()
			telemetryService.captureTerminalExecution(captured, "vscode", captured ? "clipboard" : "none")
			// For terminals without shell integration, we can't know when the command completes
			// So we'll just emit the continue event after a delay
			this.emit("completed", this.getCompletionDetails())
			this.emit("continue")
			this.emit("no_shell_integration")
			// setTimeout(() => {
			// 	Logger.log(`Emitting continue after delay for terminal`)
			// 	// can't emit completed since we don't if the command actually completed, it could still be running server
			// }, 500) // Adjust this delay as needed
		}
	}

	// Inspired by https://github.com/sindresorhus/execa/blob/main/lib/transform/split.js
	private emitIfEol(chunk: string) {
		this.buffer += chunk
		let lineEndIndex: number
		while ((lineEndIndex = this.buffer.indexOf("\n")) !== -1) {
			const line = this.buffer.slice(0, lineEndIndex).trimEnd() // removes trailing \r
			// Remove \r if present (for Windows-style line endings)
			// if (line.endsWith("\r")) {
			// 	line = line.slice(0, -1)
			// }
			this.emit("line", line)
			this.buffer = this.buffer.slice(lineEndIndex + 1)
		}
	}

	private emitRemainingBufferIfListening() {
		if (this.buffer && this.isListening) {
			const remainingBuffer = this.removeLastLineArtifacts(this.buffer)
			if (remainingBuffer) {
				this.emit("line", remainingBuffer)
			}
			this.buffer = ""
			this.lastRetrievedIndex = this.fullOutput.length
		}
	}

	continue() {
		this.emitRemainingBufferIfListening()
		this.isListening = false
		this.removeAllListeners("line")
		this.emit("continue")
	}

	/**
	 * Get output that hasn't been retrieved yet.
	 * Truncates if output is too large to prevent context window overflow.
	 * @returns The unretrieved output (truncated if necessary)
	 */
	getUnretrievedOutput(): string {
		const unretrieved = this.fullOutput.slice(this.lastRetrievedIndex)
		this.lastRetrievedIndex = this.fullOutput.length

		// Bound the output by lines *and* bytes: a single minified line can be
		// hundreds of KB, and this text lands in environment_details on every
		// request.
		const lines = unretrieved.split("\n")
		return this.removeLastLineArtifacts(processOutputLines(lines, MAX_UNRETRIEVED_LINES))
	}

	getCompletionDetails(): TerminalCompletionDetails {
		return {
			exitCode: this.exitCode,
			signal: this.signal,
		}
	}

	// some processing to remove artifacts like '%' at the end of the buffer (it seems that since vsode uses % at the beginning of newlines in terminal, it makes its way into the stream)
	// This modification will remove '%', '$', '#', or '>' followed by optional whitespace
	removeLastLineArtifacts(output: string) {
		const lines = output.trimEnd().split("\n")
		if (lines.length > 0) {
			const lastLine = lines[lines.length - 1]
			// Remove prompt characters and trailing whitespace from the last line
			lines[lines.length - 1] = lastLine.replace(/[%$#>]\s*$/, "")
		}
		return lines.join("\n").trimEnd()
	}
}

export type TerminalProcessResultPromise = VscodeTerminalProcess & Promise<void>

// Similar to execa's ResultPromise, this lets us create a mixin of both a TerminalProcess and a Promise: https://github.com/sindresorhus/execa/blob/main/lib/methods/promise.js
export function mergePromise(process: VscodeTerminalProcess, promise: Promise<void>): TerminalProcessResultPromise {
	const nativePromisePrototype = (async () => {})().constructor.prototype
	const descriptors = ["then", "catch", "finally"].map(
		(property) => [property, Reflect.getOwnPropertyDescriptor(nativePromisePrototype, property)] as const,
	)
	for (const [property, descriptor] of descriptors) {
		if (descriptor) {
			const value = descriptor.value.bind(promise)
			Reflect.defineProperty(process, property, { ...descriptor, value })
		}
	}
	return process as TerminalProcessResultPromise
}
