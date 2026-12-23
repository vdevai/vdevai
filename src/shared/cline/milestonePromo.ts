/**
 * Milestone promo types shared between the extension host and the webview.
 *
 * The promoted milestones are small at first (3, 5, 10 completions) and then
 * every 5 tasks (15, 20, 25, ...). A promo is shown once per milestone.
 */

/** Actions we log for the funnel: rendered -> clicked Sign in -> closed. */
export const MILESTONE_PROMO_ACTIONS = ["shown", "clicked_signin", "closed"] as const
export type MilestonePromoAction = (typeof MILESTONE_PROMO_ACTIONS)[number]

export const MILESTONE_PROMO_STEP = 5
export const MILESTONE_PROMO_SEEDS: readonly number[] = [3, 5, 10]

/**
 * True when `count` is a promo milestone: 3, 5, 10, 15, 20, 25, ...
 * (every multiple of 5 from 10 onward; 5 is also included).
 */
export function isMilestone(count: number): boolean {
	if (!Number.isInteger(count) || count <= 0) return false
	if (MILESTONE_PROMO_SEEDS.includes(count)) return true
	if (count < 10) return false
	return count % MILESTONE_PROMO_STEP === 0
}

/** The promo milestone reached by a completed-task count, or null. */
export function milestoneForCount(count: number): number | null {
	return isMilestone(count) ? count : null
}

/**
 * Highest milestone at or below `count`, or null when `count` is below the
 * first one. Closed form (no loop) so it is cheap enough to evaluate on every
 * state post: milestones are 3, 5, then every multiple of 5 from 10 onward.
 */
export function latestMilestoneAtOrBelow(count: number): number | null {
	if (!Number.isInteger(count) || count < MILESTONE_PROMO_SEEDS[0]) return null
	if (count >= 10) return Math.floor(count / MILESTONE_PROMO_STEP) * MILESTONE_PROMO_STEP
	return count >= 5 ? 5 : 3
}

/**
 * Milestone that should be shown now, or null. A milestone already presented
 * (`lastShown >= milestone`) is suppressed so each milestone is shown once.
 */
export function pendingMilestone(count: number, lastShown: number): number | null {
	const milestone = milestoneForCount(count)
	if (milestone === null) return null
	if (lastShown >= milestone) return null
	return milestone
}

/**
 * Highest milestone at or below `count` that has not yet been shown, or null.
 *
 * Drives the homepage promo straight from the task count: a user with 6
 * completed tasks sees milestone 5 until it is shown/dismissed, then nothing
 * until 10. Deliberately independent of whether a task *just* completed - the
 * count alone decides, so the promo can appear on any homepage visit.
 */
export function nextUnshownMilestone(count: number, lastShown: number): number | null {
	const milestone = latestMilestoneAtOrBelow(count)
	if (milestone === null) return null
	return milestone > lastShown ? milestone : null
}
