/**
 * Milestone promo types shared between the extension host and the webview.
 *
 * The promoted milestones are small at first (3, 5, 10 completions) and then
 * every 5 tasks (15, 20, 25, ...). A promo is shown once per milestone.
 */

/** Actions we log for the funnel: rendered → clicked Sign in → closed. */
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
 * Highest milestone `<= count` that has not yet been shown, or null.
 *
 * Used for the "existing user on extension open" path: a user who already
 * completed (say) 6 tasks when the feature shipped should still see their most
 * recent crossed milestone (5) once, rather than only future completions. Older
 * milestones below it are considered already passed and skipped — we show at
 * most one promo per open, always the most relevant one.
 */
export function nextUnshownMilestone(count: number, lastShown: number): number | null {
	if (!Number.isInteger(count) || count <= 0) return null
	// Walk down from `count` to the nearest milestone we haven't shown yet.
	for (let candidate = count; candidate > lastShown; candidate--) {
		if (isMilestone(candidate)) return candidate
	}
	return null
}
