/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { expect } from "chai"
import { describe, it } from "mocha"
import { createFallbackLatch } from "../fallbackLatch"

describe("fallback latch", () => {
	it("starts inactive and activates only for the current request", () => {
		const latch = createFallbackLatch()

		expect(latch.isActive()).to.equal(false)
		latch.activate()
		expect(latch.isActive()).to.equal(true)
	})

	it("resets at the start of every request", () => {
		// Regression: the Cloud → BYOK handover used to be permanent for the life
		// of the task, so upgrading free → Pro mid-task never restored Cloud
		// routing; the task kept calling the (often dead) BYOK pool.
		const latch = createFallbackLatch()
		latch.activate()

		latch.beginTurn()

		expect(latch.isActive()).to.equal(false)
	})
})
