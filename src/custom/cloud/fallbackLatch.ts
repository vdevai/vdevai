/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

/**
 * Per-request fallback latch for the Cloud provider.
 *
 * The Cloud → BYOK/Ollama fallback used to be a permanent, task-scoped flag:
 * once a request hit the trial/quota 402, every later turn of that task went
 * straight to the local pool. Upgrading to Pro mid-task therefore never
 * restored Cloud routing — the task kept calling (often dead) BYOK keys until
 * a brand-new task created a new handler.
 *
 * The decision now lasts exactly one API request: every turn tries Cloud first
 * again and only falls back if *this* turn fails.
 */
export interface FallbackLatch {
	/** Start a new request: Cloud is attempted again. */
	beginTurn(): void
	/** Cloud failed for this request; use the local pool until it ends. */
	activate(): void
	isActive(): boolean
}

export function createFallbackLatch(): FallbackLatch {
	let active = false
	return {
		beginTurn() {
			active = false
		},
		activate() {
			active = true
		},
		isActive() {
			return active
		},
	}
}
