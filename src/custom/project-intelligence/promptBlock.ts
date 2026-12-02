/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { PI_BLOCK_TAG, PI_DEFAULT_BUDGET, PI_FILE_ORDER, PI_POOLED_BUDGET, type PiFileName } from "./constants"
import type { PiSnapshot } from "./store"

const SECTION_TITLES: Record<PiFileName, string> = {
	overview: "Overview",
	patterns: "Patterns",
	progress: "Progress",
}

/**
 * Budget for the injected block. Pooled free keys (omniroute) can be capped as
 * low as 8k TPM, and the pre-send trimmer only shrinks the system prompt, so the
 * user block has to stay small there.
 */
export function resolveProjectIntelligenceBudget(providerId?: string, useCompactPrompt?: boolean): number {
	if (useCompactPrompt) {
		return PI_POOLED_BUDGET
	}
	return providerId === "omniroute" ? PI_POOLED_BUDGET : PI_DEFAULT_BUDGET
}

/**
 * One short instruction, inside the cached prefix, so updates cost nothing on
 * every turn and nothing at all when Project Intelligence is disabled.
 */
export const PI_MAINTENANCE_INSTRUCTION = `<!-- Project Intelligence: when you finish this task, append exactly one <pi_update> block to your attempt_completion result only when you have durable facts. Groups: milestones (real completed outcomes), decisions (durable choices made), patterns (reusable conventions only), next. Max 3 one-line bullets per group, facts only, no code, no build/install/commit steps. -->`

/** Removes the leading `# Heading` from a section file. */
export function stripLeadingHeading(markdown: string): string {
	const lines = markdown.replace(/\r\n/g, "\n").trim().split("\n")
	if (lines.length && /^#\s+/.test(lines[0].trim())) {
		return lines.slice(1).join("\n").trim()
	}
	return markdown.trim()
}

/**
 * Formats the `<project_intelligence>` user-content block. Deterministic so the
 * prompt prefix stays byte-identical across turns (prompt caching).
 */
export function formatProjectIntelligenceBlock(snapshot: PiSnapshot, options: { dir?: string } = {}): string {
	const sections: string[] = []

	for (const name of PI_FILE_ORDER) {
		const body = stripLeadingHeading(snapshot[name] ?? "")
		if (!body) {
			continue
		}
		sections.push(`## ${SECTION_TITLES[name]}\n${body}`)
	}

	if (!sections.length) {
		return ""
	}

	const body = `${sections.join("\n\n")}\n\n${PI_MAINTENANCE_INSTRUCTION}`
	const dir = options.dir ?? ".project-ai"
	return `<${PI_BLOCK_TAG} dir="${dir}" chars="${body.length}">\n${body}\n</${PI_BLOCK_TAG}>`
}

/** True when a message already carries an injected snapshot. */
export function hasProjectIntelligenceBlock(text: string | undefined): boolean {
	return typeof text === "string" && text.includes(`<${PI_BLOCK_TAG}`)
}
