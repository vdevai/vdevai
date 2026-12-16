/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { PI_INIT_MARKER, PI_MAX_BULLETS_PER_GROUP, type PiFileName } from "./constants"
import { cleanBullet } from "./store"

export interface PiUpdate {
	milestones: string[]
	decisions: string[]
	patterns: string[]
	next: string[]
}

const GROUP_ALIASES: Array<{ group: keyof PiUpdate; pattern: RegExp }> = [
	{ group: "milestones", pattern: /^(milestones?|done|completed|completed milestones?)$/i },
	{ group: "decisions", pattern: /^(decisions?|key decisions?)$/i },
	{ group: "patterns", pattern: /^(patterns?|conventions?|architecture)$/i },
	{ group: "next", pattern: /^(next|next steps?|todo|to do|pending|pending tasks?)$/i },
]

const HEADING_RE = /^\s*(?:#{1,6}\s*)?([a-zA-Z][a-zA-Z _-]{1,40})\s*:?\s*$/
const BULLET_RE = /^\s*[-*+]\s+(.+)$/

function pushUnique(target: string[], value: string, limit: number): void {
	if (!value || target.length >= limit) {
		return
	}
	const key = value.toLowerCase()
	if (target.some((existing) => existing.toLowerCase() === key)) {
		return
	}
	target.push(value)
}

/** Parses the body of a `<pi_update>` block into grouped bullets. */
export function parsePiUpdateBody(body: string): PiUpdate {
	const update: PiUpdate = { milestones: [], decisions: [], patterns: [], next: [] }
	let current: keyof PiUpdate | undefined

	for (const rawLine of body.replace(/\r\n/g, "\n").split("\n")) {
		const line = rawLine.trim()
		if (!line) {
			continue
		}
		const heading = HEADING_RE.exec(line)
		if (heading) {
			const name = heading[1]?.trim() ?? ""
			const alias = GROUP_ALIASES.find((entry) => entry.pattern.test(name))
			if (alias) {
				current = alias.group
				continue
			}
		}
		const bullet = BULLET_RE.exec(line)
		if (!bullet || !current) {
			continue
		}
		pushUnique(update[current], cleanBullet(bullet[1] ?? ""), PI_MAX_BULLETS_PER_GROUP + 2)
	}

	return update
}

export function hasUpdateContent(update: PiUpdate | undefined): boolean {
	if (!update) {
		return false
	}
	return update.milestones.length + update.decisions.length + update.patterns.length + update.next.length > 0
}

/**
 * Removes a `<pi_update>` block from an `attempt_completion` result and parses
 * it. Tolerates an unterminated block (partial streaming) by stripping the tail.
 */
export function extractPiUpdate(result: string | undefined): { text: string; update?: PiUpdate } {
	if (!result) {
		return { text: result ?? "" }
	}

	// Allow attributes on the opening tag (e.g. `<pi_update groups="next">`) —
	// a bare `\s*>` regex missed those and let the raw block leak into the UI.
	const closed = /<\s*pi_update\b[^>]*>([\s\S]*?)<\s*\/\s*pi_update\s*>/i.exec(result)
	if (closed) {
		return {
			text: result.replace(closed[0], "").trim(),
			update: parsePiUpdateBody(closed[1] ?? ""),
		}
	}

	const openIndex = result.search(/<\s*pi_update\b[^>]*>/i)
	if (openIndex !== -1) {
		const body = result.slice(openIndex)
		return {
			text: result.slice(0, openIndex).trim(),
			update: parsePiUpdateBody(body),
		}
	}

	return { text: result }
}

/** Used by the partial (streaming) handler so the tag never flashes in the UI. */
export function stripPiUpdateFromPartial(text: string | undefined): string | undefined {
	if (!text) {
		return text
	}
	const index = text.search(/<\s*pi_update\b[^>]*>/i)
	return index === -1 ? text : text.slice(0, index).trimEnd()
}

export interface PiInitPayload {
	overview?: string
	patterns?: string
	progress?: string
}

/** Extracts the `<pi_init>` payload produced by the indexing task. */
export function extractPiInit(result: string | undefined): { text: string; files?: PiInitPayload } {
	if (!result) {
		return { text: result ?? "" }
	}
	const match = /<\s*pi_init\s*>([\s\S]*?)<\s*\/\s*pi_init\s*>/i.exec(result)
	if (!match) {
		return { text: result }
	}

	const body = match[1] ?? ""
	const section = (name: PiFileName): string | undefined => {
		const re = new RegExp(`<\\s*${name}\\s*>([\\s\\S]*?)<\\s*/\\s*${name}\\s*>`, "i")
		const found = re.exec(body)
		const value = found?.[1]?.trim()
		return value ? value : undefined
	}

	const files: PiInitPayload = {
		overview: section("overview"),
		patterns: section("patterns"),
		progress: section("progress"),
	}
	const hasFiles = Object.values(files).some((value) => !!value)
	return {
		text: result.replace(match[0], "").trim(),
		files: hasFiles ? files : undefined,
	}
}

export function isProjectIntelligenceInitTask(firstTaskText: string | undefined): boolean {
	if (typeof firstTaskText !== "string") {
		return false
	}
	// Either the expanded prompt (marker) or the short `/init-pi` task text: the
	// one-click button starts the task as the slash command so the chat stays clean.
	return firstTaskText.includes(PI_INIT_MARKER) || /(^|\s)\/init-pi(?=\s|$)/.test(firstTaskText)
}

export interface DeriveLocalUpdatesInput {
	title?: string
	taskProgress?: string
	editedFiles?: string[]
}

/**
 * Deterministic fallback when the model did not emit `<pi_update>`:
 * completed checklist items become milestones, unchecked ones become next steps.
 */
export function deriveLocalUpdates(input: DeriveLocalUpdatesInput): PiUpdate {
	const update: PiUpdate = { milestones: [], decisions: [], patterns: [], next: [] }
	const checklist = input.taskProgress ?? ""

	for (const rawLine of checklist.replace(/\r\n/g, "\n").split("\n")) {
		const line = rawLine.trim()
		const done = /^[-*+]\s*\[[xX]\]\s*(.+)$/.exec(line)
		if (done) {
			pushUnique(update.milestones, cleanBullet(done[1] ?? ""), PI_MAX_BULLETS_PER_GROUP)
			continue
		}
		const open = /^[-*+]\s*\[\s*\]\s*(.+)$/.exec(line)
		if (open) {
			pushUnique(update.next, cleanBullet(open[1] ?? ""), PI_MAX_BULLETS_PER_GROUP)
		}
	}

	if (!update.milestones.length && input.title) {
		update.milestones.push(cleanBullet(input.title))
	}

	const edited = (input.editedFiles ?? []).filter(Boolean)
	if (!update.milestones.length && edited.length) {
		const listed = edited.slice(0, 4).join(", ")
		update.milestones.push(cleanBullet(`Touched ${edited.length} file(s): ${listed}`))
	}

	return update
}

export interface SummarySections {
	milestones: string[]
	next: string[]
}

/**
 * Parses the compaction summary (numbered sections) for problem-solving and
 * pending work. Local only: the summarizer call already happened.
 */
export function parseSummaryForPi(summary: string | undefined): SummarySections {
	const result: SummarySections = { milestones: [], next: [] }
	if (!summary) {
		return result
	}

	const lines = summary.replace(/\r\n/g, "\n").split("\n")
	let current: "milestones" | "next" | undefined
	// Parse the summary by heading. Supports both the numbered Cline schema
	// and the VdevAI three-section schema (`## COMPLETED & VERIFIED TASKS`,
	// `## CURRENT ACTIVE REQUEST`, `## KEY TECHNICAL STATE`).
	const numberedHeadingRe = /^\s*\d+\.\s+(.+?)\s*:?\s*$/
	const markdownHeadingRe = /^\s*#{2,4}\s+(.+?)\s*$/

	for (const rawLine of lines) {
		const line = rawLine.trim()
		const numbered = numberedHeadingRe.exec(line)
		const headingName = numbered?.[1] ?? markdownHeadingRe.exec(line)?.[1]
		if (headingName) {
			if (/completed & verified|problem solving|current work/i.test(headingName)) {
				current = "milestones"
			} else if (/current active request|pending tasks|next step|key technical state/i.test(headingName)) {
				current = "next"
			} else {
				current = undefined
			}
			continue
		}
		if (!current) {
			continue
		}
		const bullet = BULLET_RE.exec(line)
		const value = bullet ? (bullet[1] ?? "") : ""
		if (!value) {
			continue
		}
		// Summaries often nest markdown ("- - [ ] task"): drop list/checkbox noise.
		const normalized = value
			.replace(/^[-*+]\s+/, "")
			.replace(/^\[[xX ]?\]\s*/, "")
			.trim()
		if (/^(?:required files?|active progress|constraints?|gotchas?)\b/i.test(normalized)) {
			continue
		}
		const cleaned = cleanBullet(normalized)
		if (cleaned.length < 8) {
			continue
		}
		pushUnique(result[current], cleaned, PI_MAX_BULLETS_PER_GROUP)
	}

	return result
}
