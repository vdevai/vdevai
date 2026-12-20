/**
 * Milestone promo counter (extension host side).
 *
 * Pure milestone math lives in `@shared/cline/milestonePromo` so the webview
 * shares exactly one source of truth. This module adds the impure part:
 * persisting the completed-task counter with a per-task guard (a task may call
 * `attempt_completion` more than once via follow-up feedback).
 */
import { nextUnshownMilestone, pendingMilestone } from "@shared/cline/milestonePromo"

export { isMilestone, milestoneForCount, nextUnshownMilestone, pendingMilestone } from "@shared/cline/milestonePromo"

/** Stored keys the milestone counter reads/writes. */
export type MilestoneStateKey =
	| "completedTaskCount"
	| "lastShownMilestonePromo"
	| "lastMilestonePromoTaskUlid"
	| "milestonePromoSeeded"
	| "pendingMilestonePromo"

/** Minimal StateManager surface used here (keeps tests free of the real class). */
export interface MilestoneStateReader {
	getGlobalStateKey: (key: MilestoneStateKey) => any
	setGlobalState: (key: MilestoneStateKey, value: any) => void
}

export interface RecordCompletionResult {
	/** New total completed tasks after this call. */
	count: number
	/** Milestone that should be shown now, or null. */
	pending: number | null
	/** True when this call was skipped because the ulid was already counted. */
	alreadyCounted: boolean
}

/**
 * Increment the completed-task counter for `ulid` and report the promo state.
 * Idempotent per ulid: repeated completions of the same task do not increment.
 */
export function recordTaskCompletion(state: MilestoneStateReader, ulid: string): RecordCompletionResult {
	const previousUlid = state.getGlobalStateKey("lastMilestonePromoTaskUlid")
	const current = Number(state.getGlobalStateKey("completedTaskCount") ?? 0)

	if (previousUlid && previousUlid === ulid) {
		return { count: current, pending: null, alreadyCounted: true }
	}

	const count = current + 1
	state.setGlobalState("completedTaskCount", count)
	state.setGlobalState("lastMilestonePromoTaskUlid", ulid)

	const lastShown = Number(state.getGlobalStateKey("lastShownMilestonePromo") ?? 0)
	return { count, pending: pendingMilestone(count, lastShown), alreadyCounted: false }
}

export interface InitPromoResult {
	/** Milestone to display on this open, or null. */
	pending: number | null
	/** Total completed tasks after seeding. */
	count: number
	/** True when the count was seeded from task history on first run. */
	seeded: boolean
}

/**
 * Seed the completed-task counter the first time the milestone feature runs,
 * so existing users (who completed tasks before the feature shipped) are
 * counted too. Prefers `taskHistory.length` when the stored counter is lower.
 *
 * Run once per install (guarded by `milestonePromoSeeded`); safe to call on
 * every open thereafter.
 */
export function seedCompletedTaskCount(
	state: MilestoneStateReader,
	taskHistoryLength: number,
): { count: number; seeded: boolean } {
	const alreadySeeded = state.getGlobalStateKey("milestonePromoSeeded") === true
	const stored = Number(state.getGlobalStateKey("completedTaskCount") ?? 0)
	const history = Number.isFinite(taskHistoryLength) ? Math.max(0, taskHistoryLength) : 0

	// Seed to the larger of the stored counter and the observed history size, so
	// a fresh install with pre-existing tasks is credited without ever
	// regressing a counter that already advanced via live completions.
	const count = alreadySeeded ? stored : Math.max(stored, history)

	if (!alreadySeeded) {
		state.setGlobalState("completedTaskCount", count)
		state.setGlobalState("milestonePromoSeeded", true)
	}

	return { count, seeded: !alreadySeeded }
}

/**
 * Startup path: seed the counter (first run only) and return the highest
 * crossed-but-unshown milestone so an existing user sees a promo on open,
 * not only after their next completion. Does NOT mark it shown — the webview
 * acknowledges via `pendingMilestonePromo` when it actually renders.
 */
export function initializeMilestonePromoOnOpen(
	state: MilestoneStateReader,
	taskHistoryLength: number,
): InitPromoResult & { alreadyPending: number | undefined } {
	const { count, seeded } = seedCompletedTaskCount(state, taskHistoryLength)
	const alreadyPending = state.getGlobalStateKey("pendingMilestonePromo") as number | undefined
	const lastShown = Number(state.getGlobalStateKey("lastShownMilestonePromo") ?? 0)
	const pending = nextUnshownMilestone(count, lastShown)
	return { pending, count, seeded, alreadyPending }
}
