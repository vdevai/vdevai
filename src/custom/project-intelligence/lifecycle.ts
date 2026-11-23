/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { PI_FILE_TOOL_NAMES } from "./constants"
import { formatProjectIntelligenceBlock, resolveProjectIntelligenceBudget } from "./promptBlock"
import { mergeIntoProjectIntelligence, readProjectIntelligence } from "./store"
import { deriveLocalUpdates, hasUpdateContent, type PiUpdate, parseSummaryForPi } from "./updates"

export interface PiClineMessageLike {
	type?: string
	say?: string
	text?: string
}

/** Pulls touched file paths out of `say="tool"` messages (deduped, capped). */
export function collectEditedFiles(messages: PiClineMessageLike[], limit = 12): string[] {
	const files: string[] = []
	const seen = new Set<string>()
	for (const message of messages) {
		if (message.type !== "say" || message.say !== "tool" || !message.text) {
			continue
		}
		try {
			const tool = JSON.parse(message.text) as { tool?: string; path?: string; content?: string }
			const names = new Set<string>()
			const isFileEdit = typeof tool.tool === "string" && PI_FILE_TOOL_NAMES.has(tool.tool)
			// Only count write-like tools: a `read_file` result must not look like an edit.
			if (isFileEdit && tool.path) {
				names.add(tool.path)
			}
			if (isFileEdit && tool.tool === "applyPatch" && tool.content) {
				for (const match of tool.content.matchAll(/^\*\*\* (?:Add|Update|Delete) File: (.+)$/gm)) {
					if (match[1]) {
						names.add(match[1].trim())
					}
				}
			}
			for (const name of names) {
				if (!name || seen.has(name)) {
					continue
				}
				seen.add(name)
				files.push(name)
				if (files.length >= limit) {
					return files
				}
			}
		} catch {
			// ignore malformed tool messages
		}
	}
	return files
}

/**
 * Reads `.project-ai/` and formats the turn-1 context block. Returns undefined
 * when the feature is off, the folder is missing, or the budget is exhausted.
 */
export async function buildProjectIntelligenceContext(
	cwd: string | undefined,
	options: { enabled: boolean; providerId?: string; useCompactPrompt?: boolean; maxChars?: number },
): Promise<string | undefined> {
	if (!options.enabled || !cwd) {
		return undefined
	}
	const budget = options.maxChars ?? resolveProjectIntelligenceBudget(options.providerId, options.useCompactPrompt)
	const snapshot = await readProjectIntelligence(cwd, budget)
	if (!snapshot) {
		return undefined
	}
	const block = formatProjectIntelligenceBlock(snapshot)
	return block || undefined
}

export interface RecordCompletionInput {
	cwd: string
	/** Parsed `<pi_update>` from the completion result, when present. */
	update?: PiUpdate
	taskProgress?: string
	title?: string
	messages?: PiClineMessageLike[]
	now?: number
}

/**
 * Merges task-completion facts into `.project-ai/` locally (no LLM request).
 * Failures are swallowed: completion must never be blocked by this.
 */
export async function recordProjectIntelligenceCompletion(input: RecordCompletionInput): Promise<void> {
	const update = hasUpdateContent(input.update)
		? (input.update as PiUpdate)
		: deriveLocalUpdates({
				title: input.title,
				taskProgress: input.taskProgress,
				editedFiles: collectEditedFiles(input.messages ?? []),
			})

	const progress = [...update.milestones, ...update.next]
	const patterns = [...update.decisions, ...update.patterns]
	if (!progress.length && !patterns.length) {
		return
	}

	await mergeIntoProjectIntelligence(input.cwd, { progress, patterns }, { now: input.now })
}

export interface FlushBeforeCompactionInput {
	cwd: string
	/** Summary text produced by the summarizer, when available. */
	summary?: string
	taskProgress?: string
	messages?: PiClineMessageLike[]
	now?: number
}

/**
 * Flushes progress right before conversation history is truncated. Runs
 * independently of the PreCompact hook so it also covers mechanical truncation.
 */
export async function flushProjectIntelligenceBeforeCompaction(input: FlushBeforeCompactionInput): Promise<void> {
	const parsed = parseSummaryForPi(input.summary)
	const fallback =
		parsed.milestones.length || parsed.next.length
			? undefined
			: deriveLocalUpdates({
					taskProgress: input.taskProgress,
					editedFiles: collectEditedFiles(input.messages ?? []),
				})

	const progress =
		parsed.milestones.length || parsed.next.length
			? [...parsed.milestones, ...parsed.next]
			: [...(fallback?.milestones ?? []), ...(fallback?.next ?? [])]

	if (!progress.length) {
		return
	}

	await mergeIntoProjectIntelligence(input.cwd, { progress }, { now: input.now })
}
