import { strict as assert } from "node:assert"
import { isMilestone, milestoneForCount, nextUnshownMilestone, pendingMilestone } from "@shared/cline/milestonePromo"
import {
	initializeMilestonePromoOnOpen,
	type MilestoneStateReader,
	recordTaskCompletion,
	seedCompletedTaskCount,
} from "../milestonePromo"

describe("milestonePromo math", () => {
	it("selects the seeded milestones 3, 5, 10", () => {
		assert.equal(isMilestone(3), true)
		assert.equal(isMilestone(5), true)
		assert.equal(isMilestone(10), true)
	})

	it("skips non-milestones", () => {
		for (const count of [1, 2, 4, 6, 7, 8, 9, 11, 12]) {
			assert.equal(isMilestone(count), false, `count ${count} should not be a milestone`)
		}
	})

	it("hits every 5 tasks after 10", () => {
		for (const count of [15, 20, 25, 30, 55, 100]) {
			assert.equal(isMilestone(count), true, `count ${count} should be a milestone`)
		}
	})

	it("milestoneForCount returns the count or null", () => {
		assert.equal(milestoneForCount(3), 3)
		assert.equal(milestoneForCount(4), null)
		assert.equal(milestoneForCount(25), 25)
	})

	it("suppresses milestones already shown", () => {
		assert.equal(pendingMilestone(5, 0), 5)
		assert.equal(pendingMilestone(5, 5), null)
		assert.equal(pendingMilestone(5, 10), null)
		assert.equal(pendingMilestone(10, 5), 10)
		assert.equal(pendingMilestone(11, 10), null)
	})

	it("nextUnshownMilestone finds the highest crossed milestone for existing users", () => {
		// Existing user who already completed 6 tasks and nothing shown yet → 5.
		assert.equal(nextUnshownMilestone(6, 0), 5)
		// 13 tasks, 5 already shown → 10.
		assert.equal(nextUnshownMilestone(13, 5), 10)
		// 7 tasks but 5 already shown → nothing new until 10.
		assert.equal(nextUnshownMilestone(7, 5), null)
		// Exact milestone count counts itself.
		assert.equal(nextUnshownMilestone(3, 0), 3)
		// Nothing for zero/negative.
		assert.equal(nextUnshownMilestone(0, 0), null)
	})

	it("derives the promo from the count alone, independent of completion events", () => {
		// The homepage uses this pure function: no "just completed" input exists,
		// so any count >= a milestone surfaces it on an ordinary homepage visit.
		assert.equal(nextUnshownMilestone(6, 0), 5) // 6 tasks, nothing shown → 5
		assert.equal(nextUnshownMilestone(6, 5), null) // already shown 5 → nothing
		assert.equal(nextUnshownMilestone(9, 5), null) // still below 10
		assert.equal(nextUnshownMilestone(10, 5), 10) // crossing 10 → 10
		assert.equal(nextUnshownMilestone(27, 20), 25) // 27 tasks, 20 shown → 25
	})
})

/** In-memory StateManager stub for the impure counter. */
function makeState(initial: Partial<Record<string, unknown>> = {}) {
	const store: Record<string, unknown> = { completedTaskCount: 0, lastShownMilestonePromo: 0, ...initial }
	const state: MilestoneStateReader = {
		getGlobalStateKey: (key) => store[key],
		setGlobalState: (key, value) => {
			store[key] = value
		},
	}
	return { state, store }
}

describe("recordTaskCompletion", () => {
	it("increments once and reports a crossed milestone", () => {
		const { state, store } = makeState({ completedTaskCount: 2 })
		const result = recordTaskCompletion(state, "ulid-1")
		assert.equal(result.count, 3)
		assert.equal(result.pending, 3)
		assert.equal(store.completedTaskCount, 3)
	})

	it("is idempotent per task ulid (no double count on follow-ups)", () => {
		const { state } = makeState({ completedTaskCount: 2 })
		recordTaskCompletion(state, "same-ulid")
		const second = recordTaskCompletion(state, "same-ulid")
		assert.equal(second.count, 3)
		assert.equal(second.pending, null)
		assert.equal(second.alreadyCounted, true)
	})

	it("does not re-show a milestone that was already shown", () => {
		const { state } = makeState({ completedTaskCount: 4, lastShownMilestonePromo: 5 })
		const result = recordTaskCompletion(state, "ulid-5")
		assert.equal(result.count, 5)
		assert.equal(result.pending, null)
	})
})

describe("seed + open-time promo for existing users", () => {
	it("seeds the counter from task history on first run", () => {
		const { state, store } = makeState({ completedTaskCount: 0 })
		const result = seedCompletedTaskCount(state, 6)
		assert.equal(result.count, 6)
		assert.equal(result.seeded, true)
		assert.equal(store.completedTaskCount, 6)
		assert.equal(store.milestonePromoSeeded, true)
	})

	it("never regresses a counter that already advanced", () => {
		const { state, store } = makeState({ completedTaskCount: 12 })
		const result = seedCompletedTaskCount(state, 4)
		assert.equal(result.count, 12)
		assert.equal(store.completedTaskCount, 12)
	})

	it("runs seeding only once", () => {
		const { state, store } = makeState({ completedTaskCount: 6, milestonePromoSeeded: true })
		const result = seedCompletedTaskCount(state, 20)
		assert.equal(result.seeded, false)
		assert.equal(result.count, 6)
		assert.equal(store.completedTaskCount, 6)
	})

	it("surfaces the highest unshown milestone on open (existing 6-task user)", () => {
		const { state, store } = makeState({ completedTaskCount: 0 })
		const init = initializeMilestonePromoOnOpen(state, 6)
		assert.equal(init.count, 6)
		assert.equal(init.seeded, true)
		assert.equal(init.pending, 5)
		// Open-time init must NOT mark it shown; the webview acknowledges later.
		assert.equal(store.lastShownMilestonePromo, 0)
	})

	it("does not surface a milestone that was already shown", () => {
		const { state } = makeState({ completedTaskCount: 9, milestonePromoSeeded: true, lastShownMilestonePromo: 5 })
		const init = initializeMilestonePromoOnOpen(state, 9)
		assert.equal(init.pending, null)
	})

	it("reports a pending milestone once count crosses 10 on a later open", () => {
		const { state } = makeState({ completedTaskCount: 10, milestonePromoSeeded: true, lastShownMilestonePromo: 5 })
		const init = initializeMilestonePromoOnOpen(state, 10)
		assert.equal(init.pending, 10)
	})
})
