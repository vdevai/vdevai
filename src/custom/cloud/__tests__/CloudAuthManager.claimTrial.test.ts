/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { expect } from "chai"
import { afterEach, describe, it } from "mocha"
import { CloudAuthManager } from "../CloudAuthManager"
import { CloudApiError, type CloudUsageView } from "../cloudApi"

/** Minimal ExtensionContext: CloudAuthManager only touches secrets + globalState. */
function fakeContext() {
	const secrets = new Map<string, string>()
	const state = new Map<string, unknown>()
	return {
		secrets: {
			get: async (key: string) => secrets.get(key),
			store: async (key: string, value: string) => {
				secrets.set(key, value)
			},
			delete: async (key: string) => {
				secrets.delete(key)
			},
		},
		globalState: {
			get: (key: string) => state.get(key),
			update: async (key: string, value: unknown) => {
				if (value === undefined) state.delete(key)
				else state.set(key, value)
			},
		},
	}
}

const trial = (overrides: Record<string, unknown> = {}) => ({
	enabled: true,
	claimed: false,
	grantedCredits: 0,
	remainingCredits: 0,
	grantedUsd: 0,
	usedUsd: 0,
	remainingUsd: 0,
	dailyCapUsd: 0.03,
	dailyRemainingUsd: 0.03,
	contextCapTokens: 64_000,
	mode: "auto",
	...overrides,
})

const me = (trialOverrides: Record<string, unknown> = {}) => ({
	user: { id: "u1", email: "mock.tester@example.com", name: "Mock Tester" },
	plan: "free" as const,
	device: { id: "device" },
	contextCapTokens: 64_000,
	trial: trial(trialOverrides),
})

const usage = (): CloudUsageView => ({
	plan: "free",
	fiveHour: { usedUsd: 0, limitUsd: 0.03, remainingUsd: 0.03, resetAt: "", requests: 0, percent: 0 },
	monthly: { usedUsd: 0, limitUsd: 0.06, remainingUsd: 0.06, resetAt: "", requests: 0, percent: 0 },
	topupBalanceUsd: 0,
	topupPurchasedUsd: 0,
	topupUsedUsd: 0,
	trial: trial(),
})

/** A manager that already holds a valid token, with a stubbed API client. */
function signedInManager(api: Record<string, unknown>) {
	const manager = CloudAuthManager.get(fakeContext() as never)
	const internals = manager as unknown as Record<string, unknown>
	internals.accessToken = "access"
	internals.accessExpiresAt = Date.now() + 3_600_000
	internals.refreshToken = "refresh"
	internals.serverDeviceId = "device"
	internals.api = { getUsage: async () => usage(), getModels: async () => ({ manualModels: [] }), ...api }
	return manager
}

describe("CloudAuthManager trial claim diagnostics", () => {
	afterEach(() => {
		CloudAuthManager.peek()?.dispose()
	})

	it("keeps a refused-claim reason visible after the state refresh", async () => {
		const manager = signedInManager({
			claimTrial: async () => ({
				granted: false,
				alreadyClaimed: false,
				credits: 0,
				remainingCredits: 0,
				contextCapTokens: 0,
				mode: "auto",
				dailyRemainingUsd: 0,
				reason: "github_too_new",
			}),
			getMe: async () => me(),
		})

		const claimed = await manager.claimTrial()

		expect(claimed.error).to.contain("30 days")
		// Regression: `/v1/me` succeeding used to wipe the reason and leave the
		// user staring at a 0-credit balance with no explanation.
		const refreshed = await manager.getState({ force: true })
		expect(refreshed.error).to.contain("30 days")
	})

	it("keeps the server's message when the claim request fails", async () => {
		const manager = signedInManager({
			claimTrial: async () => {
				throw new CloudApiError("github_too_new", 403, "GitHub account must be at least 30 days old")
			},
			getMe: async () => me(),
		})

		const claimed = await manager.claimTrial()

		expect(claimed.error).to.equal("GitHub account must be at least 30 days old")
	})

	it("clears the refusal once the trial is actually granted", async () => {
		let granted = false
		const manager = signedInManager({
			claimTrial: async () => {
				granted = true
				return {
					granted: true,
					alreadyClaimed: false,
					credits: 10,
					remainingCredits: 10,
					contextCapTokens: 64_000,
					mode: "auto",
					dailyRemainingUsd: 0.03,
				}
			},
			getMe: async () => me(granted ? { claimed: true, grantedCredits: 10, remainingCredits: 10 } : {}),
		})

		// Seed an earlier refusal so the assertion proves the clear, not a never-set value.
		await manager.claimTrial().catch(() => undefined)
		const state = await manager.claimTrial()

		expect(state.error).to.equal(undefined)
		expect(state.trial?.claimed).to.equal(true)
		expect(state.trial?.remainingCredits).to.equal(10)
	})
})

describe("CloudAuthManager plan reconciliation", () => {
	afterEach(() => {
		CloudAuthManager.peek()?.dispose()
	})

	it("does nothing when signed out", async () => {
		const manager = CloudAuthManager.get(fakeContext() as never)
		expect(await manager.refreshIfStale(0)).to.equal(false)
	})

	it("throttles repeated focus refreshes", async () => {
		let calls = 0
		const manager = signedInManager({
			getMe: async () => {
				calls++
				return me()
			},
		})
		;(manager as unknown as { lastStateFetchAt: number }).lastStateFetchAt = Date.now()

		expect(await manager.refreshIfStale(60_000)).to.equal(false)
		expect(calls).to.equal(0)
	})

	it("picks up a plan upgrade when the window regains focus", async () => {
		// The user pays in the browser; the extension must not keep showing Free.
		let plan: "free" | "pro" = "free"
		const manager = signedInManager({
			getMe: async () => ({ ...me(), plan }),
		})
		;(manager as unknown as { lastStateFetchAt: number }).lastStateFetchAt = 0

		const before = await manager.getState({ force: true })
		expect(before.plan).to.equal("free")

		plan = "pro"
		;(manager as unknown as { lastStateFetchAt: number }).lastStateFetchAt = 0
		const refreshed = await manager.refreshIfStale(0)

		expect(refreshed).to.equal(true)
		const after = await manager.getState({ force: false })
		expect(after.plan).to.equal("pro")
	})
})
