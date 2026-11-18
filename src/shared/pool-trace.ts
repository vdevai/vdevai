/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

/**
 * One step of a pooled request, emitted as a `provider_trace` message so the
 * webview can render the routing map (Phase 1 visuals) without re-deriving
 * anything from prose.
 */
export type ProviderTraceEventKind = "attempt" | "trim" | "error" | "success"

export interface ProviderTraceEvent {
	kind: ProviderTraceEventKind
	provider: string
	model?: string
	/** Request size for this attempt, in estimated tokens. */
	estimate?: number
	/** Provider tokens-per-minute cap used for budgeting. */
	cap?: number
	/** Drop/trim description for `trim` events (e.g. "dropped SKILLS+CAPABILITIES"). */
	reason?: string
	/** HTTP status for `error` events. */
	status?: number
	/** Time to first token for `success` events. */
	latencyMs?: number
}

export interface ProviderTrace {
	/** Attempts in order, including the one that succeeded. */
	events: ProviderTraceEvent[]
	/** Slot count considered for this request. */
	slots?: number
}

/**
 * Emitted when the request cannot fit any key in the pool — always because of
 * the provider's per-minute cap, never because VdevAI gave up early. Drives the
 * actionable "provider limit" card (new task / add key / upgrade).
 */
export interface BudgetExceededInfo {
	/** Total request size we needed to send, in estimated tokens. */
	requested: number
	/** Messages + tool schemas alone (cannot be trimmed). */
	fixed: number
	/** Tightest per-minute cap in the pool. */
	tightestCap?: number
	/** Providers and their caps that were considered. */
	caps: Array<{ provider: string; cap: number }>
	/**
	 * Providers that were actually called and failed, with the reason — lets the
	 * card distinguish "tried and rate-limited" from "cannot fit the cap".
	 */
	failures?: Array<{ provider: string; model?: string; status?: number; reason?: string }>
	/**
	 * How many times in a row this task has failed on the provider cap. Shown in
	 * the card so a manual Retry doesn't feel like an unexplained loop.
	 */
	attempt?: number
}
