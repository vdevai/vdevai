/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

/**
 * State + title for a command row.
 *
 * A command row is one message that passes through three states: waiting for
 * approval, running, finished. The title used to be a constant
 * ("VdevAI is ready to run this command:"), so a command that had already
 * completed still looked like a pending prompt — users read a finished task as
 * stuck. Keep the three states explicit here so the copy cannot drift again.
 */
export interface CommandRowState {
	/** The approval ask is still unanswered (the row is the last message). */
	pending: boolean
	/** Approved and producing output, no completion/exit status yet. */
	executing: boolean
	/** Exit status received (or the command was left running in the background). */
	completed: boolean
	/**
	 * An approval ask the task moved past without running it — typically the
	 * verification command suggested by `attempt_completion` when the user typed
	 * a follow-up instead of approving. It must not read as "ready to run" (the
	 * task is over) nor as "Skipped" (nothing was declined on purpose).
	 */
	suggested: boolean
}

export const COMMAND_LABEL_PENDING = "VdevAI is ready to run this command:"
export const COMMAND_LABEL_EXECUTING = "Running command:"
export const COMMAND_LABEL_COMPLETED = "Command finished:"
export const COMMAND_LABEL_SUGGESTED = "Suggested command:"
export const COMMAND_LABEL_IDLE = "Command:"

export function classifyCommandRow(input: {
	/** Does this row represent a command at all (ask or say)? */
	isCommand: boolean
	/** `message.type === "ask"` — only asks can be pending approval. */
	isAsk: boolean
	isLast: boolean
	commandCompleted?: boolean
	/** The row already carries command output (the `Output:` marker). */
	hasOutput: boolean
}): CommandRowState {
	if (!input.isCommand) return { pending: false, executing: false, completed: false, suggested: false }
	const completed = input.commandCompleted === true
	const neverRan = input.isAsk && !completed && !input.hasOutput
	// A `say: command` row is already approved, and a completed row is history:
	// neither can be "pending", even when it is the last message on screen.
	const pending = neverRan && input.isLast
	const suggested = neverRan && !input.isLast
	// A say-command is approved and has started even before its first output
	// chunk arrives. Calling that "Not run" made a live command look idle.
	const executing = !completed && (input.hasOutput || !input.isAsk)
	return { pending, executing, completed, suggested }
}

export function commandRowLabel({ pending, executing, completed, suggested }: CommandRowState): string {
	if (completed) return COMMAND_LABEL_COMPLETED
	if (executing) return COMMAND_LABEL_EXECUTING
	if (pending) return COMMAND_LABEL_PENDING
	if (suggested) return COMMAND_LABEL_SUGGESTED
	return COMMAND_LABEL_IDLE
}
