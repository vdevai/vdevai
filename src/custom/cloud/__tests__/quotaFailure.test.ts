/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { CLOUD_QUOTA_MESSAGE } from "@shared/cloud/quotaMessage"
import { expect } from "chai"
import { describe, it } from "mocha"
import { createCloudQuotaFailure, isCloudQuotaFailure, quotaReason } from "../quotaFailure"

describe("cloud quota failure", () => {
	it("marks a spent ledger as a non-retryable 402", () => {
		const failure = createCloudQuotaFailure({ code: "QUOTA_EXCEEDED", message: "credits are used up" })

		expect(failure).to.be.instanceOf(Error)
		expect(failure.name).to.equal("CloudQuotaExhausted")
		expect(failure.status).to.equal(402)
		expect(failure.code).to.equal("QUOTA_EXCEEDED")
		// Task skips its 2s/4s/8s ladder only when this is set.
		expect(failure.nonRetryable).to.equal(true)
		expect(failure.cloudQuotaExhausted).to.equal(true)
		expect(isCloudQuotaFailure(failure)).to.equal(true)
	})

	it("marks a full shared pool as a non-retryable 429", () => {
		const failure = createCloudQuotaFailure({ code: "TRIAL_DAILY_CAP", message: "pool full" })

		expect(failure.status).to.equal(429)
		expect(failure.code).to.equal("TRIAL_DAILY_CAP")
		expect(failure.nonRetryable).to.equal(true)
	})

	it("does not flag unrelated errors", () => {
		expect(isCloudQuotaFailure(new Error("boom"))).to.equal(false)
		expect(isCloudQuotaFailure(undefined)).to.equal(false)
	})

	describe("quotaReason", () => {
		it("keeps the trial upsell for a genuine trial failure, without duplicating it", () => {
			const reason = quotaReason({
				error: { message: CLOUD_QUOTA_MESSAGE },
			})
			expect(reason).to.equal(CLOUD_QUOTA_MESSAGE)
			expect(reason.match(/Credits are used up/g)).to.have.length(1)
		})

		it("does not relabel a Pro window limit as trial exhaustion", () => {
			// Regression: every 402 got the "Your 10 free VdevAI Credits are used
			// up" prefix, so a successful free → Pro upgrade looked broken.
			const reason = quotaReason({ error: { message: "5-hour sprint usage limit reached" } })

			expect(reason).to.equal("5-hour sprint usage limit reached")
			expect(reason).not.to.contain("free VdevAI Credits")
			expect(reason).not.to.contain("Upgrade to Pro")
		})

		it("falls back to the generic Cloud copy when the body has no message", () => {
			expect(quotaReason(new Error(""))).to.equal(CLOUD_QUOTA_MESSAGE)
		})
	})
})
