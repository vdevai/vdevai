/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { describe, expect, it } from "vitest"
import { summarizeTrial, trialCreditsLabel } from "../trial"

describe("summarizeTrial", () => {
	it("returns undefined when the trial is not part of the account", () => {
		expect(summarizeTrial(undefined)).toBeUndefined()
		expect(summarizeTrial({ trialEnabled: false })).toBeUndefined()
	})

	it("renders a granted but unclaimed trial as 10 credits waiting", () => {
		const trial = summarizeTrial({ trialEnabled: true, trialClaimed: false, trialGrantedCredits: 0 })

		expect(trial).toMatchObject({ enabled: true, claimed: false, remaining: 0, percent: 0 })
		expect(trialCreditsLabel(trial)).toBeUndefined()
	})

	it("shows the claimed 10-credit grant and its usage", () => {
		const trial = summarizeTrial({
			trialEnabled: true,
			trialClaimed: true,
			trialGrantedCredits: 10,
			trialRemainingCredits: 7,
			trialDailyRemainingUsd: 0.03,
			trialContextCapTokens: 64_000,
		})

		expect(trial).toMatchObject({
			claimed: true,
			granted: 10,
			remaining: 7,
			used: 3,
			percent: 30,
			dailyRemainingUsd: 0.03,
			contextCapTokens: 64_000,
		})
		expect(trialCreditsLabel(trial)).toBe("7 credits")
	})

	it("never renders 0 / 0 when only the remaining balance arrives", () => {
		const trial = summarizeTrial({ trialEnabled: true, trialClaimed: true, trialRemainingCredits: 4 })

		expect(trial?.granted).toBe(4)
		expect(trial?.remaining).toBe(4)
		expect(trial?.percent).toBe(0)
	})

	it("treats a fully spent grant as 100% used", () => {
		const trial = summarizeTrial({
			trialEnabled: true,
			trialClaimed: true,
			trialGrantedCredits: 10,
			trialRemainingCredits: 0,
		})

		expect(trial?.percent).toBe(100)
		expect(trialCreditsLabel(trial)).toBeUndefined()
	})
})
