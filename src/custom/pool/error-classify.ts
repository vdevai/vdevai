/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

/**
 * Single place that turns a provider failure into a decision class. Kept pure so
 * the contract tests can replay real provider bodies (fixtures/providers/*)
 * without a network or a running extension.
 */
export type ErrorClass =
	/** Credential is invalid / disabled — never rotate, tell the user. */
	| "auth"
	/** Valid key, but out of credit or over its spend limit — use free models or top up. */
	| "credit-limit"
	/** Model id retired — rediscover and retry. */
	| "model-missing"
	/** Request larger than the provider's per-minute budget — shrink or skip. */
	| "budget-too-large"
	/** Overload / rate limit / gateway hiccup — rotate to another key. */
	| "transient"
	/** Anything else (bad request, unknown) — surface it. */
	| "fatal"

export interface ProviderErrorInput {
	status?: number
	message?: string
	/** Upstream code when a gateway wraps it in a different HTTP status. */
	bodyCode?: number
}

const AUTH_WORDS = /invalid.*(api )?key|no auth|unauthori[sz]ed|forbidden|incorrect api key|authentication/i
const CREDIT_WORDS = /limit exceeded|insufficient|quota|out of credit|balance|spend limit|payment required/i
const MODEL_WORDS = /model.*(not found|does not exist|no access|retired|decommissioned)|no endpoints found/i
const BUDGET_WORDS = /request too large|tokens per minute|exceed.*(tpm|token)|context length|too many tokens/i
const TRANSIENT_WORDS =
	/high demand|overload|temporarily|try again later|timeout|timed out|econnreset|econnrefused|socket hang up|rate limit|429|50[234]/i
// A reasoning model can finish with reasoning-only deltas and no usable content.
// Retrying the same model usually reproduces it; rotating to another key/model is
// more productive (observed with groq + gpt-oss).
const EMPTY_RESPONSE_WORDS = /empty or unparsable|failed to generate valid output|no (usable )?content|empty response/i

export function classifyProviderError({ status, message, bodyCode }: ProviderErrorInput): ErrorClass {
	const text = message ?? ""
	// Size problems win over credit wording: Groq's 413 mentions "billing" in its
	// upsell sentence, which must not be mistaken for a spend-limit failure.
	if (status === 413 || BUDGET_WORDS.test(text)) return "budget-too-large"
	// Credit/spend problems can masquerade as 403 (OpenRouter) or 402 (DeepSeek).
	if (CREDIT_WORDS.test(text)) return "credit-limit"
	if (status === 401 || status === 403) return "auth"
	if (status === 402 || bodyCode === 402) return "credit-limit"
	if (status === 404 && MODEL_WORDS.test(text)) return "model-missing"
	if (status === 400 || status === 422) {
		// Gateways wrap an upstream 5xx in a 400; treat overload as transient.
		return TRANSIENT_WORDS.test(text) ? "transient" : "fatal"
	}
	if (status === 408 || status === 409 || status === 429) return "transient"
	if (typeof status === "number" && status >= 500) return "transient"
	if (bodyCode && bodyCode >= 500) return "transient"
	if (EMPTY_RESPONSE_WORDS.test(text)) return "transient"
	if (MODEL_WORDS.test(text)) return "model-missing"
	if (TRANSIENT_WORDS.test(text)) return "transient"
	if (AUTH_WORDS.test(text)) return "auth"
	return "fatal"
}

/** Should the pool try the next key for this class of failure? */
export function shouldRotate(cls: ErrorClass): boolean {
	return cls === "transient" || cls === "model-missing" || cls === "budget-too-large"
}

/**
 * Pool-level decision: should the request move on to the *next* key?
 *
 * `shouldRotate` answers "is this worth retrying?"; a dead credential is not
 * worth retrying on the same key, but it must not dead-end a pool that still
 * has healthy keys either (a single expired key at the front used to block the
 * whole turn). When no key is left we return false so the real auth error is
 * surfaced instead of a generic "all keys failed".
 */
export function shouldRotateSlot(cls: ErrorClass, othersRemain: boolean): boolean {
	return shouldRotate(cls) || (othersRemain && cls === "auth")
}
