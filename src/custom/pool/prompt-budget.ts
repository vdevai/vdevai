/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

/**
 * Prompt budgeting for pooled providers.
 *
 * Free tiers cap the whole request per minute (Groq: 8k TPM), while Cline's
 * system prompt is ~50k characters. Instead of collecting a 413 we size the
 * request before sending: drop whole low-value sections first, and only fall
 * back to truncating the tail when that is not enough.
 *
 * Never dropped: TOOL_USE (tool contract), EDITING_FILES (edit rules),
 * SYSTEM_INFO (OS/cwd), USER_INSTRUCTIONS (AGENTS.md/.vdevairules).
 */

export const TRIM_MARKER =
	"\n\n[VdevAI: prompt trimmed to fit this provider's token budget. Use native tool calls; ask the user if context is missing.]\n"

/** ~4 characters per token is close enough for budgeting. */
export function estimateTokens(systemPromptChars: number, toolsChars: number, messagesChars: number): number {
	return Math.ceil((systemPromptChars + toolsChars + messagesChars) / 4)
}

/** Sections we may drop, cheapest-information first. */
export const DROPPABLE_SECTIONS = ["SKILLS", "CAPABILITIES", "ACT MODE VS PLAN MODE", "FEEDBACK", "OBJECTIVE"]

export interface ShrinkOptions {
	/**
	 * When native tool schemas are sent, the prose TOOL USE section is redundant
	 * and can be dropped before any truncation happens.
	 */
	hasNativeTools?: boolean
}

export interface TrimResult {
	prompt: string
	dropped: string[]
	truncated: boolean
}

/** Splits a rendered prompt on "## HEADING" boundaries. */
export function splitSections(prompt: string): Array<{ heading: string; body: string }> {
	return prompt.split(/\n(?=##\s)/).map((chunk) => {
		const match = /^##\s+(.+)$/m.exec(chunk)
		return { heading: match?.[1]?.trim().toUpperCase() ?? "", body: chunk }
	})
}

/**
 * Section-selective trimming. Returns undefined when the prompt already fits or
 * cannot be trimmed enough to matter.
 */
export function shrinkPrompt(
	systemPrompt: string,
	toolsChars: number,
	messagesChars: number,
	targetTokens: number,
	options: ShrinkOptions = {},
): TrimResult | undefined {
	const fitsIn = (chars: number) => estimateTokens(chars, toolsChars, messagesChars) <= targetTokens
	if (fitsIn(systemPrompt.length)) return undefined

	const droppable = options.hasNativeTools ? [...DROPPABLE_SECTIONS, "TOOL USE"] : DROPPABLE_SECTIONS
	const sections = splitSections(systemPrompt)
	const dropped: string[] = []
	const rebuild = () =>
		sections
			.filter((s) => !dropped.some((d) => s.heading === d || s.heading.startsWith(d)))
			.map((s) => s.body)
			.join("\n")

	for (const name of droppable) {
		if (!sections.some((s) => s.heading === name || s.heading.startsWith(name))) continue
		dropped.push(name)
		const candidate = rebuild()
		if (fitsIn(candidate.length)) {
			return { prompt: candidate, dropped: [...dropped], truncated: false }
		}
	}

	// Last resort: truncate the tail of what remains.
	const base = rebuild()
	const allowedChars = Math.floor(targetTokens * 4) - toolsChars - messagesChars
	if (allowedChars < 4_000) return undefined
	const keep = Math.max(3_000, allowedChars - TRIM_MARKER.length)
	if (base.length <= keep) return { prompt: base, dropped, truncated: false }
	return { prompt: base.slice(0, keep) + TRIM_MARKER, dropped, truncated: true }
}
