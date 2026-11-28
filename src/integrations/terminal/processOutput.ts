/**
 * Bounded command-output formatting shared by every terminal manager.
 *
 * The previous implementation truncation only by line count, which does not
 * protect the context window when a single line is huge (minified JS/CSS,
 * generated HTML, base64 blobs). This module caps the line count, each
 * individual line, and the total byte size of what is handed back to the
 * model, while keeping the head and tail of the output so failures remain
 * diagnosable.
 */

import { DEFAULT_TERMINAL_OUTPUT_LINE_LIMIT, MAX_OUTPUT_LINE_CHARS, MAX_OUTPUT_RESULT_BYTES } from "./constants"

const OUTPUT_TRUNCATED_NOTICE = "... (output truncated to fit the context window) ..."

function byteLength(value: string): number {
	return Buffer.byteLength(value, "utf8")
}

function formatBytes(bytes: number): string {
	if (bytes < 1024) {
		return `${bytes} B`
	}
	return `${Math.round(bytes / 1024)} KB`
}

/**
 * Truncate a single line that is too long to hand to the model verbatim.
 */
export function truncateOutputLine(line: string, maxChars: number = MAX_OUTPUT_LINE_CHARS): string {
	const normalized = line.endsWith("\r") ? line.slice(0, -1) : line
	if (normalized.length <= maxChars) {
		return normalized
	}

	const omitted = normalized.length - maxChars
	return `${normalized.slice(0, maxChars)} … (${omitted} more characters on this line)`
}

/**
 * Trim a string to a byte budget without splitting a multi-byte character.
 */
function clampToBytes(text: string, maxBytes: number = MAX_OUTPUT_RESULT_BYTES): string {
	if (byteLength(text) <= maxBytes) {
		return text
	}

	const marker = `\n${OUTPUT_TRUNCATED_NOTICE}`
	const budget = Math.max(0, maxBytes - byteLength(marker))
	let used = 0
	let end = 0
	for (const char of text) {
		const size = byteLength(char)
		if (used + size > budget) {
			break
		}
		used += size
		end += char.length
	}

	return `${text.slice(0, end)}${marker}`
}

/**
 * Format command output for the model: keep the head and tail, cap each line,
 * and never exceed {@link MAX_OUTPUT_RESULT_BYTES}.
 */
export function processOutputLines(
	outputLines: string[],
	overrideLimit?: number,
	maxBytes: number = MAX_OUTPUT_RESULT_BYTES,
): string {
	if (outputLines.length === 0) {
		return ""
	}

	const configuredLimit = overrideLimit ?? DEFAULT_TERMINAL_OUTPUT_LINE_LIMIT
	const lineLimit = Math.max(2, Math.floor(configuredLimit))
	const lines = outputLines.map((line) => truncateOutputLine(line))

	const headLimit = Math.ceil(lineLimit / 2)
	const halfBudget = Math.floor(maxBytes / 2)

	const head: string[] = []
	let headBytes = 0
	let headEnd = 0
	while (headEnd < lines.length && head.length < headLimit) {
		const lineBytes = byteLength(lines[headEnd]) + 1
		if (head.length > 0 && headBytes + lineBytes > halfBudget) {
			break
		}
		head.push(lines[headEnd])
		headBytes += lineBytes
		headEnd++
	}

	const tail: string[] = []
	let tailBytes = 0
	let tailStart = lines.length
	while (tailStart > headEnd && head.length + tail.length < lineLimit) {
		const lineBytes = byteLength(lines[tailStart - 1]) + 1
		if (tail.length > 0 && tailBytes + lineBytes > halfBudget) {
			break
		}
		tail.push(lines[tailStart - 1])
		tailBytes += lineBytes
		tailStart--
	}
	tail.reverse()

	const omittedLines = lines.length - head.length - tail.length
	if (omittedLines <= 0) {
		return clampToBytes([...head, ...tail].join("\n").trim(), maxBytes)
	}

	const omittedBytes = lines.slice(headEnd, tailStart).reduce((total, line) => total + byteLength(line) + 1, 0)
	const marker = `... (${omittedLines} lines / ${formatBytes(omittedBytes)} omitted) ...`

	return clampToBytes([...head, marker, ...tail].join("\n").trim(), maxBytes)
}
