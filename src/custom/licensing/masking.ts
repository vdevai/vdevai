/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

/**
 * Masks a secret for display purposes. Kept in a dependency-free module so it
 * can be unit-tested without pulling in `vscode`.
 */
export function maskSecret(secret: string): string {
	const trimmed = secret.trim()
	if (trimmed.length <= 8) {
		return "•".repeat(Math.max(trimmed.length, 4))
	}
	return `${trimmed.slice(0, 3)}${"•".repeat(8)}${trimmed.slice(-4)}`
}

/**
 * Cleans a pasted API key.
 *
 * Keys are ASCII for every provider, but clipboard payloads often carry
 * artefacts: the "✓" badge next to a copied key, smart quotes, zero-width
 * spaces or a BOM. Those break `fetch` with
 *   "Cannot convert argument to a ByteString because the character at index N
 *    has a value of 10003 which is greater than 255"
 * because HTTP headers are ByteStrings. We normalise and drop anything
 * non-printable, then trim.
 */
export function sanitizeApiKey(raw: string): string {
	if (!raw) {
		return ""
	}
	return raw
		.normalize("NFKC")
		.replace(/[\u200B-\u200D\uFEFF]/g, "") // zero-width + BOM
		.replace(/["'`<>]/g, "") // quotes / angle brackets from copy buttons
		.replace(/[^\x21-\x7E]/g, "") // everything outside printable ASCII
		.trim()
}

/** True when `sanitizeApiKey` had to change the value. */
export function hadToSanitize(raw: string): boolean {
	return raw.trim() !== sanitizeApiKey(raw)
}
