/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { describe, expect, it } from "vitest"
import { addonCredits, creditsForTopupUsd, creditsFromUsd, formatCredits } from "../credits"

describe("VdevAI Credits", () => {
	it("maps the Pro allowance to 1,000 monthly credits", () => {
		expect(creditsFromUsd(2.84)).toBe(1000)
		expect(creditsFromUsd(0.75)).toBe(264)
		expect(creditsFromUsd(0)).toBe(0)
	})

	it("uses the exact add-on slider values", () => {
		expect(addonCredits(5)).toBe(600)
		expect(addonCredits(10)).toBe(1250)
		expect(addonCredits(15)).toBe(1950)
		expect(addonCredits(20)).toBe(2600)
	})

	it("shows exact pack balances and formats them", () => {
		expect(creditsForTopupUsd(1.72)).toBe(600)
		expect(creditsForTopupUsd(3.6)).toBe(1250)
		expect(creditsForTopupUsd(5.48)).toBe(1950)
		expect(creditsForTopupUsd(7.36)).toBe(2600)
		expect(creditsForTopupUsd(0)).toBe(0)
		expect(formatCredits(1250)).toBe("1,250")
	})
})
