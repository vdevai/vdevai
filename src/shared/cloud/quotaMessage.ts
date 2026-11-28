/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

/**
 * Copy helper for Cloud quota failures.
 *
 * The server echoes the same upgrade sentence in its error body, so blindly
 * appending it printed the whole message twice ("… or connect your own BYOK
 * key. Your 10 free VdevAI Credits are used up. …"). Keep one copy and only add
 * genuinely new detail.
 */
export const CLOUD_QUOTA_MESSAGE =
	"Your 10 free VdevAI Credits are used up. Upgrade to Pro ($7.99/mo for 1,000 VdevAI Credits + DEEP mode) or connect your own BYOK key."

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

/**
 * A pattern that matches our own sentence regardless of casing, punctuation or
 * whitespace drift, so a verbatim server echo (once or repeated) can be removed.
 */
const basePattern = (): RegExp => {
	const words = CLOUD_QUOTA_MESSAGE.toLowerCase()
		.split(/[^a-z0-9]+/)
		.filter(Boolean)
		.map(escapeRegExp)
	return new RegExp(words.join("[^a-z0-9]+"), "gi")
}

export function formatCloudQuotaMessage(detail?: string): string {
	const extra = (detail ?? "").trim()
	if (!extra) {
		return CLOUD_QUOTA_MESSAGE
	}

	const pattern = basePattern()
	const hasBase = pattern.test(extra)
	pattern.lastIndex = 0
	if (!hasBase) {
		return `${CLOUD_QUOTA_MESSAGE} ${extra}`
	}

	// Remove every copy of our sentence and keep only the genuinely new detail.
	const leftover = extra
		.replace(pattern, " ")
		.replace(/\s+/g, " ")
		.replace(/^[\s.!,;:]+|[\s,;:]+$/g, "")
		.trim()
	return leftover ? `${CLOUD_QUOTA_MESSAGE} ${leftover}` : CLOUD_QUOTA_MESSAGE
}

/**
 * True when a failure means "Cloud credits are spent", where the fix is an
 * upgrade rather than another BYOK key.
 */
export function isCloudCreditsExhausted(text?: string): boolean {
	if (!text) return false
	return /VdevAI Credits|QUOTA_EXCEEDED|free trial (?:credits|pool)/i.test(text)
}
