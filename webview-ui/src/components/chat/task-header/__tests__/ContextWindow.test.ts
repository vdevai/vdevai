/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { describe, expect, it } from "vitest"
import { getContextChipState } from "../ContextWindow"

describe("getContextChipState", () => {
	it("shows neutral Compact below 75%", () => {
		expect(getContextChipState(74.9, false)).toMatchObject({
			label: "Compact",
			tone: "neutral",
			autoCompactThreshold: 0.92,
		})
	})

	it("shows Compact Now from 75% through 91.9%", () => {
		expect(getContextChipState(75, false)).toMatchObject({ label: "Compact Now", tone: "warm" })
		expect(getContextChipState(91.9, false)).toMatchObject({ label: "Compact Now", tone: "warm" })
	})

	it("shows Auto-compact at the 92% safety threshold", () => {
		expect(getContextChipState(92, false)).toMatchObject({
			label: "Auto-compact",
			tone: "auto",
			autoCompactThreshold: 0.92,
		})
	})

	it("shows Auto-compact from 75% when auto-compact is enabled", () => {
		expect(getContextChipState(75, true)).toMatchObject({
			label: "Auto-compact",
			tone: "auto",
			autoCompactThreshold: 0.75,
		})
	})

	it("clamps percentages to the context window range", () => {
		expect(getContextChipState(-1, false).percentage).toBe(0)
		expect(getContextChipState(120, false).percentage).toBe(100)
	})
})
