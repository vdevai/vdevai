/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { expect } from "chai"
import { describe, it } from "mocha"
import { cloudModelId, normalizeCloudPlanId, PLAN_CONTEXT_CAPS } from "../cloudApi"

describe("cloudApi plan and model aliases", () => {
	it("normalizes retired plans to Pro", () => {
		expect(normalizeCloudPlanId("starter")).to.equal("pro")
		expect(normalizeCloudPlanId("max")).to.equal("pro")
		expect(normalizeCloudPlanId("pro")).to.equal("pro")
		expect(normalizeCloudPlanId("free")).to.equal("free")
		expect(normalizeCloudPlanId(undefined)).to.equal("free")
		expect(PLAN_CONTEXT_CAPS.pro).to.equal(160_000)
	})

	it("uses the alias for AUTO even when a manual model is persisted", () => {
		expect(cloudModelId("auto", "kimi-k3.1")).to.equal("vdev-auto")
		expect(cloudModelId("auto")).to.equal("vdev-auto")
	})

	it("sends a manual model only in DEEP", () => {
		expect(cloudModelId("deep", "kimi-k3.1")).to.equal("vdev/manual:kimi-k3.1")
		expect(cloudModelId("deep", "  ")).to.equal("vdev-deep")
		expect(cloudModelId("deep")).to.equal("vdev-deep")
	})
})
