/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { describe, expect, it } from "vitest"
import { estimateHoursRemaining, PLAN_HOURLY_COST_USD } from "../useCloud"

describe("cloud estimated hours", () => {
	it("uses the logged AUTO burn rate on Pro", () => {
		expect(PLAN_HOURLY_COST_USD.pro.auto).toBe(0.106)
		expect(estimateHoursRemaining(2.84, "pro")).toBe(26.8)
	})

	it("uses the DeepSeek V4 Pro DEEP rate", () => {
		expect(PLAN_HOURLY_COST_USD.pro.deep).toBe(0.24)
		expect(estimateHoursRemaining(2.84, "pro", Number.POSITIVE_INFINITY, "deep")).toBe(11.8)
		expect(estimateHoursRemaining(3.6, "pro", Number.POSITIVE_INFINITY, "deep")).toBe(15)
	})

	it("caps the 5-hour view", () => {
		expect(estimateHoursRemaining(2.84, "pro", 5)).toBe(5)
		expect(estimateHoursRemaining(0.75, "pro", 5, "deep")).toBe(3.1)
	})
})
