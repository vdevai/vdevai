/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { describe, expect, it } from "vitest"
import { getContextChipState } from "../ContextWindow"

describe("getContextChipState", () => {
	it("uses Cline's 80% effective trigger for a 200K window", () => {
		expect(getContextChipState(79.9, false, 200_000)).toMatchObject({
			label: "Compact",
			tone: "neutral",
			autoCompactThreshold: 0.8,
		})
		expect(getContextChipState(80, false, 200_000)).toMatchObject({ label: "Compact Now", tone: "warm" })
	})

	it("uses Cline's 75% auto-condense threshold when enabled", () => {
		expect(getContextChipState(75, true, 200_000)).toMatchObject({
			label: "Auto-compact",
			tone: "auto",
			autoCompactThreshold: 0.75,
		})
		expect(getContextChipState(74.9, true, 200_000)).toMatchObject({ label: "Compact", tone: "neutral" })
	})

	it("respects the smaller buffer for 64K windows (37K usable)", () => {
		expect(getContextChipState(57.7, false, 64_000)).toMatchObject({ label: "Compact", tone: "neutral" })
		expect(getContextChipState(57.9, false, 64_000)).toMatchObject({ label: "Compact Now", tone: "warm" })
	})

	it("respects the 128K buffer (98K usable)", () => {
		expect(getContextChipState(76.5, false, 128_000)).toMatchObject({ label: "Compact", tone: "neutral" })
		expect(getContextChipState(76.6, false, 128_000)).toMatchObject({ label: "Compact Now", tone: "warm" })
	})

	it("clamps percentages to the context window range", () => {
		expect(getContextChipState(-1, false).percentage).toBe(0)
		expect(getContextChipState(120, false).percentage).toBe(100)
	})
})
