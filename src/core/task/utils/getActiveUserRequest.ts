import type { ClineMessage } from "@shared/ExtensionMessage"

/**
 * Maximum number of characters copied verbatim into the compaction anchor.
 * The full request stays in the (pre-truncation) history; the anchor only has to
 * be long enough to survive a lossy model-written summary.
 */
const MAX_REQUEST_CHARS = 8_000
const MAX_CONTINUATION_CHARS = 2_000
const MAX_CONTINUATIONS = 6
const MAX_COMPLETED_REQUESTS = 5
const MAX_COMPLETED_LABEL_CHARS = 160

/** The tool-result prefix every accepted `attempt_completion` writes back. */
const COMPLETION_MARKER = "[attempt_completion] Result: Done"

type TagKind = "task" | "feedback" | "instruction" | "completion"

interface TagMatch {
	index: number
	kind: TagKind
	text: string
}

const TAG_PATTERNS: Array<{ kind: TagKind; regex: RegExp }> = [
	{ kind: "task", regex: /<task>([\s\S]*?)<\/task>/gi },
	{ kind: "feedback", regex: /<feedback>([\s\S]*?)<\/feedback>/gi },
	{ kind: "instruction", regex: /<answer>([\s\S]*?)<\/answer>/gi },
	{ kind: "instruction", regex: /<user_message>([\s\S]*?)<\/user_message>/gi },
]

export interface ActiveUserRequest {
	/**
	 * The user request whose work is still in progress, reproduced verbatim.
	 * A follow-up sent after an `attempt_completion` replaces the original task.
	 */
	request?: string
	/**
	 * Later user input that refines the active request (answers to
	 * `ask_followup_question`, resume-box instructions, tool-denied feedback,
	 * "too many mistakes" guidance). Mid-task answers are part of the current
	 * request - they never start a new one and never complete it.
	 */
	continuations: string[]
	/**
	 * Requests that an `attempt_completion` actually followed. Only these may be
	 * treated as done; an interruption or an answer never completes a request.
	 */
	completedRequests: string[]
}

export interface ActiveUserRequestInput {
	apiHistory?: ReadonlyArray<{ role?: string; content?: unknown }>
	clineMessages?: ClineMessage[]
}

interface ContentBlockLike {
	type?: string
	text?: string
	content?: unknown
}

function blockText(block: ContentBlockLike): string {
	if (block.type === "text" && typeof block.text === "string") {
		return block.text
	}
	if (block.type === "tool_result") {
		if (typeof block.content === "string") {
			return block.content
		}
		if (Array.isArray(block.content)) {
			return block.content
				.map((inner) =>
					inner && typeof inner === "object" && (inner as ContentBlockLike).type === "text"
						? String((inner as ContentBlockLike).text ?? "")
						: "",
				)
				.join("\n")
		}
	}
	return ""
}

function messageText(content: unknown): string {
	if (typeof content === "string") {
		return content
	}
	if (Array.isArray(content)) {
		return content.map((block) => (block && typeof block === "object" ? blockText(block as ContentBlockLike) : "")).join("\n")
	}
	return ""
}

function extractMatches(text: string): TagMatch[] {
	const matches: TagMatch[] = []

	const completionIndex = text.indexOf(COMPLETION_MARKER)
	if (completionIndex !== -1) {
		matches.push({ index: completionIndex, kind: "completion", text: "" })
	}

	for (const { kind, regex } of TAG_PATTERNS) {
		regex.lastIndex = 0
		let match = regex.exec(text)
		while (match !== null) {
			const value = (match[1] ?? "").trim()
			if (value) {
				matches.push({ index: match.index, kind, text: value })
			}
			match = regex.exec(text)
		}
	}

	return matches.sort((a, b) => a.index - b.index)
}

function cap(text: string, max: number): string {
	if (text.length <= max) {
		return text
	}
	return `${text.slice(0, max)}\n...[truncated; the full request is in the conversation history]`
}

function labelOf(text: string): string {
	const firstLine = text.split("\n").find((line) => line.trim().length > 0) ?? text
	return cap(firstLine.trim(), MAX_COMPLETED_LABEL_CHARS)
}

function dedupe(values: string[]): string[] {
	const seen = new Set<string>()
	const result: string[] = []
	for (const value of values) {
		const key = value.toLowerCase()
		if (!value || seen.has(key)) {
			continue
		}
		seen.add(key)
		result.push(value)
	}
	return result
}

function normalize(request: string | undefined, continuations: string[], completed: string[]): ActiveUserRequest {
	return {
		request: request ? cap(request, MAX_REQUEST_CHARS) : undefined,
		continuations: dedupe(continuations)
			.slice(-MAX_CONTINUATIONS)
			.map((text) => cap(text, MAX_CONTINUATION_CHARS)),
		completedRequests: dedupe(completed.map(labelOf)).slice(-MAX_COMPLETED_REQUESTS),
	}
}

/**
 * Walks the API conversation history and reconstructs which user request is
 * still active. This is the deterministic counterpart of the model-written
 * compaction summary: after `keep="none"` truncation every user message except
 * the first pair is deleted, so the summary is otherwise the only source of the
 * current request and any drift sends the agent back to completed work.
 */
function fromApiHistory(messages: ReadonlyArray<{ role?: string; content?: unknown }>): ActiveUserRequest {
	let request: string | undefined
	let continuations: string[] = []
	const completed: string[] = []

	for (const message of messages) {
		if (message.role !== "user") {
			continue
		}

		const matches = extractMatches(messageText(message.content))
		// A completion marker only opens a new request inside the SAME message
		// (the tool result that carries both "Result: Done" and the feedback).
		let justCompleted = false

		for (const match of matches) {
			switch (match.kind) {
				case "completion":
					justCompleted = true
					if (request) {
						completed.push(request)
					}
					request = undefined
					continuations = []
					break
				case "task":
					request = match.text
					continuations = []
					justCompleted = false
					break
				case "feedback":
					// `attempt_completion` feedback starts a new request; tool-denied /
					// mistake feedback refines the request that is already running.
					if (justCompleted || request === undefined) {
						request = match.text
						continuations = []
					} else {
						continuations.push(match.text)
					}
					justCompleted = false
					break
				case "instruction":
					// Mid-task answers and resume-box instructions are part of the
					// current request, unless no request is active (fresh follow-up).
					if (justCompleted || request === undefined) {
						request = match.text
						continuations = []
					} else {
						continuations.push(match.text)
					}
					justCompleted = false
					break
			}
		}
	}

	return normalize(request, continuations, completed)
}

/** Falls back to the persisted UI rows when the API history is unavailable. */
function fromClineMessages(messages: ClineMessage[]): ActiveUserRequest {
	let request: string | undefined
	let continuations: string[] = []
	const completed: string[] = []
	let sawCompletion = false

	for (const message of messages) {
		const isCompletion =
			(message.say === "completion_result" && message.partial !== true) || message.ask === "completion_result"
		if (isCompletion) {
			if (request) {
				completed.push(request)
			}
			request = undefined
			continuations = []
			sawCompletion = true
			continue
		}

		const text = message.text?.trim()
		if (!text) {
			continue
		}
		if (message.say === "task") {
			request = text
			continuations = []
			sawCompletion = false
			continue
		}
		if (message.say === "user_feedback") {
			// A feedback row after a completion is a follow-up request; anything
			// else (tool denial, mistake guidance) refines the running request.
			if (sawCompletion || request === undefined) {
				request = text
				continuations = []
			} else {
				continuations.push(text)
			}
			sawCompletion = false
		}
	}

	return normalize(request, continuations, completed)
}

export function getActiveUserRequest(input: ActiveUserRequestInput): ActiveUserRequest {
	const fromHistory = input.apiHistory?.length ? fromApiHistory(input.apiHistory) : undefined
	if (fromHistory?.request) {
		return fromHistory
	}

	const fromMessages = input.clineMessages?.length ? fromClineMessages(input.clineMessages) : undefined
	if (fromMessages?.request) {
		return fromMessages
	}

	return fromHistory ?? fromMessages ?? { continuations: [], completedRequests: [] }
}

/**
 * Renders the deterministic block appended to the continuation prompt. It is
 * intentionally separate from the summary so a lossy summary cannot move the
 * agent back onto an earlier request.
 */
export function formatActiveUserRequestAnchor(context: ActiveUserRequest): string {
	const sections: string[] = []

	if (context.request) {
		sections.push("## ACTIVE USER REQUEST (authoritative - copied verbatim from the conversation, not from the summary)")
		sections.push(`<user_message>\n${context.request}\n</user_message>`)
		if (context.continuations.length > 0) {
			sections.push(
				`### User instructions given during this request (still part of it)\n${context.continuations
					.map((text) => `- ${text}`)
					.join("\n")}`,
			)
		}
		sections.push(
			"If the summary above disagrees with this block, THIS block wins. Execute only this request. Do not go back to, reassess, or redo an earlier request that already reached completion.",
		)
	}

	if (context.completedRequests.length > 0) {
		sections.push(
			`### Requests already completed - do NOT redo\n${context.completedRequests.map((text) => `- ${text}`).join("\n")}`,
		)
	}

	return sections.join("\n\n")
}
