/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { describe, expect, it } from "vitest"
import { getContextChipState } from "../ContextWindow"

describe("getContextChipState", () => {
	it("shows neutral Compact below 85%", () => {
		expect(getContextChipState(84.9, false)).toMatchObject({
			label: "Compact",
			tone: "neutral",
			autoCompactThreshold: 0.85,
		})
	})

	it("shows Compact Now at the 85% trigger", () => {
		expect(getContextChipState(85, false)).toMatchObject({ label: "Compact Now", tone: "warm" })
		expect(getContextChipState(100, false)).toMatchObject({ label: "Compact Now", tone: "warm" })
	})

	it("shows Auto-compact from 85% when auto-compact is enabled", () => {
		expect(getContextChipState(85, true)).toMatchObject({
			label: "Auto-compact",
			tone: "auto",
			autoCompactThreshold: 0.85,
		})
		expect(getContextChipState(84.9, true)).toMatchObject({ label: "Compact", tone: "neutral" })
	})

	it("clamps percentages to the context window range", () => {
		expect(getContextChipState(-1, false).percentage).toBe(0)
		expect(getContextChipState(120, false).percentage).toBe(100)
	})
})
