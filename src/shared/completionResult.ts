/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

/**
 * Sanitises the text shown in the "Task Completed" card.
 *
 * Models sometimes nest protocol parameters inside `<result>` — typically a
 * `<task_progress>` checklist, but also `<command>` or a stray `</result>`:
 *
 * ```
 * <attempt_completion>
 * <result>
 * Fixed the bug.
 * <task_progress>
 * - [x] inspect
 * </task_progress>
 * </result>
 * </attempt_completion>
 * ```
 *
 * The parameter parser reads the *first* `</result>` as the end of the result
 * body, so every tag after it ends up inside `params.result` and was rendered
 * verbatim in the completion card (and copied by the copy button, printed by
 * the CLI, and fed back to the model as user feedback).
 *
 * The helpers below strip those structural blocks/tags. They are deliberately
 * conservative: only tags that belong to the `attempt_completion` protocol are
 * touched, and a *dangling* tag is only recognised when it starts its own line
 * (how the protocol is written), so prose that merely mentions
 * `` `<task_progress>` `` stays intact.
 */

/** Tags that start a nested protocol block whose *body* must be dropped too. */
const BLOCK_TAGS = ["task_progress", "command", "pi_update", "pi_init"] as const

/**
 * Tags that mark the end of the visible result body: everything from the first
 * one onwards is protocol noise that leaked past `</result>`.
 */
const BOUNDARY_TAGS = ["command", "task_progress", "attempt_completion"] as const

/** Every tag that may be left behind as an orphan (`</result>`, `<result">`, ...). */
const ALL_TAGS = [...BLOCK_TAGS, ...BOUNDARY_TAGS, "result"] as const

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

function alternation(tags: readonly string[]): string {
	return tags.map(escapeRegExp).join("|")
}

/** Opening tag for `tag`, tolerating attributes and a stray quote (`<task_progress">`). */
function openTag(tag: string): string {
	return `<\\s*${escapeRegExp(tag)}\\b[^>]*>`
}

/** Complete nested block: dropped wherever it appears (a pair is unambiguous). */
function blockRegExp(tag: string): RegExp {
	return new RegExp(`${openTag(tag)}[\\s\\S]*?<\\s*/\\s*${escapeRegExp(tag)}\\s*>`, "gi")
}

/**
 * Finds the first *dangling* structural tag (one that starts a line) and returns
 * its index, or -1. Unterminated blocks and stray closing tags are only ever
 * treated as noise at the start of a line.
 */
function findDanglingTagIndex(text: string): number {
	const names = alternation(BOUNDARY_TAGS)
	const match = new RegExp(`(?:^|\\n)[ \\t]*(<\\s*/?\\s*(?:${names})\\b)`, "i").exec(text)
	if (!match) {
		return -1
	}
	return match.index + match[0].length - (match[1]?.length ?? 0)
}

/** Orphan protocol tags that survived, either on their own line or trailing. */
function orphanTagRegExps(): RegExp[] {
	const names = alternation(ALL_TAGS)
	return [
		// A tag occupying its own line (drop the whole line).
		new RegExp(`(?:^|\\n)[ \\t]*<\\s*/?\\s*(?:${names})\\b[^>]*>[ \\t]*(?=\\n|$)`, "gi"),
		// A tag trailing the very end of the text (e.g. `Done.</result>`).
		new RegExp(`[ \\t]*<\\s*/?\\s*(?:${names})\\b[^>]*>[ \\t]*$`, "i"),
	]
}

/**
 * Removes leaked protocol blocks/tags from a completion result.
 *
 * @param text - The raw `result` text (may be `undefined` while streaming).
 * @returns The text that should be displayed, saved and reported.
 */
export function sanitizeCompletionResult(text: string | undefined): string {
	if (!text) {
		return text ?? ""
	}

	let result = text

	// 1. Drop complete nested blocks (and their bodies).
	for (const tag of BLOCK_TAGS) {
		result = result.replace(blockRegExp(tag), "")
	}

	// 2. Cut everything from the first dangling structural tag: an unterminated
	//    block or a stray closing tag means the rest of the string is noise.
	const dangling = findDanglingTagIndex(result)
	if (dangling !== -1) {
		result = result.slice(0, dangling)
	}

	// 3. Remove orphan tags that survived (e.g. a lone `</result">`).
	for (const regexp of orphanTagRegExps()) {
		result = result.replace(regexp, "")
	}

	return result.trim()
}

/**
 * Variant used while the response is still streaming: also drops a trailing,
 * half-written tag (`<task_pro`, `<`, `</`) so tags never flash in the UI.
 */
export function sanitizePartialCompletionResult(text: string | undefined): string | undefined {
	if (!text) {
		return text
	}
	const withoutTrailingTag = text.replace(/<\s*\/?\s*[a-zA-Z_][\w-]*\s*$|<\s*\/?\s*$/i, "")
	return sanitizeCompletionResult(withoutTrailingTag)
}
