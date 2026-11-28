/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { describe, expect, it } from "vitest"
import { ADDON_PACKS, addonCredits, creditsForTopupUsd, creditsFromUsd, formatCredits } from "../credits"

describe("VdevAI Credits", () => {
	it("maps the Pro allowance to 1,000 monthly credits", () => {
		expect(creditsFromUsd(2.84)).toBe(1000)
		expect(creditsFromUsd(0.75)).toBe(264)
		expect(creditsFromUsd(0)).toBe(0)
	})

	it("uses the exact add-on slider values", () => {
		expect(addonCredits(5)).toBe(600)
		expect(addonCredits(10)).toBe(1250)
		expect(addonCredits(20)).toBe(2600)
		expect(addonCredits(50)).toBe(6750)
		expect(addonCredits(100)).toBe(14000)
		expect([...ADDON_PACKS]).toEqual([5, 10, 20, 50, 100])
	})

	it("shows exact pack balances and formats them", () => {
		expect(creditsForTopupUsd(1.72)).toBe(600)
		expect(creditsForTopupUsd(3.6)).toBe(1250)
		expect(creditsForTopupUsd(7.36)).toBe(2600)
		expect(creditsForTopupUsd(19.11)).toBe(6750)
		expect(creditsForTopupUsd(39.63)).toBe(14000)
		expect(creditsForTopupUsd(0)).toBe(0)
		expect(formatCredits(1250)).toBe("1,250")
		expect(formatCredits(14000)).toBe("14,000")
	})
})
