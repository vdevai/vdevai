/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { expect } from "chai"
import { describe, it } from "mocha"
import { CloudApi, cloudModelId, describeTrialRefusal, mapTrial, normalizeCloudPlanId, PLAN_CONTEXT_CAPS } from "../cloudApi"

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

describe("cloudApi free-trial ledger", () => {
	it("reads the trial ledger in snake_case", () => {
		const trial = mapTrial({
			enabled: true,
			claimed: true,
			granted_credits: 10,
			remaining_credits: 7,
			granted_usd: 0.03,
			daily_remaining_usd: 0.01,
			context_cap_tokens: 64_000,
			claimed_at: "2026-11-25T10:00:00.000Z",
		})

		expect(trial?.claimed).to.equal(true)
		expect(trial?.grantedCredits).to.equal(10)
		expect(trial?.remainingCredits).to.equal(7)
		expect(trial?.dailyRemainingUsd).to.equal(0.01)
		expect(trial?.contextCapTokens).to.equal(64_000)
		expect(trial?.claimedAt).to.equal("2026-11-25T10:00:00.000Z")
	})

	// Regression: reading only snake_case made a granted 10-credit trial render as
	// "0 / 0 Credits", which looks exactly like a missing grant.
	it("reads the same ledger in camelCase", () => {
		const trial = mapTrial({
			enabled: true,
			claimed: true,
			grantedCredits: 10,
			remainingCredits: 9,
			dailyRemainingUsd: 0.02,
			contextCapTokens: 64_000,
			claimedAt: "2026-11-25T10:00:00.000Z",
		})

		expect(trial?.grantedCredits).to.equal(10)
		expect(trial?.remainingCredits).to.equal(9)
		expect(trial?.dailyRemainingUsd).to.equal(0.02)
		expect(trial?.claimedAt).to.equal("2026-11-25T10:00:00.000Z")
	})

	it("returns undefined when the API has no trial ledger", () => {
		expect(mapTrial(undefined)).to.equal(undefined)
		expect(mapTrial(null)).to.equal(undefined)
		expect(mapTrial("nope")).to.equal(undefined)
	})

	it("explains refused claims instead of showing a silent 0 balance", () => {
		expect(describeTrialRefusal("github_too_new")).to.contain("30 days")
		expect(describeTrialRefusal("github_not_linked")).to.contain("GitHub")
		expect(describeTrialRefusal("velocity")).to.contain("Try again")
		expect(describeTrialRefusal("")).to.contain("not granted")
		expect(describeTrialRefusal("weird_server_reason")).to.contain("weird_server_reason")
	})
})

describe("CloudApi trial claim over HTTP", () => {
	function apiWithFetch(routes: Record<string, { status?: number; body: unknown }>) {
		const calls: string[] = []
		const fetchImpl = (async (input: RequestInfo | URL) => {
			const url = String(input)
			calls.push(url)
			const path = new URL(url).pathname
			const route = routes[path]
			if (!route) {
				throw new Error(`Unexpected request: ${url}`)
			}
			return new Response(JSON.stringify(route.body), {
				status: route.status ?? 200,
				headers: { "Content-Type": "application/json" },
			})
		}) as unknown as typeof fetch
		return { calls, api: new CloudApi({ baseUrl: "http://127.0.0.1:1", fetchImpl }) }
	}

	it("reports the granted credits from a camelCase claim response", async () => {
		const { api } = apiWithFetch({
			"/v1/trial/claim": {
				body: {
					granted: true,
					alreadyClaimed: false,
					credits: 10,
					remainingCredits: 10,
					contextCapTokens: 64_000,
					mode: "auto",
					dailyRemainingUsd: 0.03,
				},
			},
		})

		const result = await api.claimTrial("token", "device")

		expect(result.granted).to.equal(true)
		expect(result.credits).to.equal(10)
		expect(result.remainingCredits).to.equal(10)
		expect(result.contextCapTokens).to.equal(64_000)
	})

	it("reports an already-claimed trial as such (idempotent)", async () => {
		const { api } = apiWithFetch({
			"/v1/trial/claim": { body: { granted: false, alreadyClaimed: true, remainingCredits: 10 } },
		})

		const result = await api.claimTrial("token")

		expect(result.granted).to.equal(false)
		expect(result.alreadyClaimed).to.equal(true)
		expect(result.remainingCredits).to.equal(10)
	})

	it("surfaces the server's refusal code and message", async () => {
		const { api } = apiWithFetch({
			"/v1/trial/claim": {
				status: 403,
				body: { error: { code: "github_too_new", message: "GitHub account must be at least 30 days old" } },
			},
		})

		let error: any
		try {
			await api.claimTrial("token")
		} catch (caught) {
			error = caught
		}
		expect(error?.code).to.equal("github_too_new")
		expect(describeTrialRefusal(error?.code)).to.contain("30 days")
	})

	it("maps the trial ledger on /v1/me and /v1/me/usage", async () => {
		const trial = { enabled: true, claimed: true, granted_credits: 10, remaining_credits: 8 }
		const { api, calls } = apiWithFetch({
			"/v1/me": {
				body: {
					user: { id: "u1", email: "mock.tester@example.com", name: "Mock Tester" },
					plan: "free",
					context_cap_tokens: 64_000,
					trial,
				},
			},
			"/v1/me/usage": {
				body: {
					plan: "free",
					windows: {},
					topup: { balance_usd: 0 },
					trial,
				},
			},
		})

		const me = await api.getMe("token")
		const usage = await api.getUsage("token")

		expect(me.trial?.remainingCredits).to.equal(8)
		expect(usage.trial?.grantedCredits).to.equal(10)
		expect(usage.trial?.remainingCredits).to.equal(8)
		expect(calls).to.have.length(2)
	})
})
