import { strict as assert } from "node:assert"
import { describe, it } from "mocha"
import type { ClineMessage } from "../ExtensionMessage"
import { getApiMetrics, getApiReqContextTokens, getLastApiReqTotalTokens } from "../getApiMetrics"

describe("getApiMetrics", () => {
	it("includes subagent_usage in aggregate totals", () => {
		const messages: ClineMessage[] = [
			{
				ts: 1,
				type: "say",
				say: "api_req_started",
				text: JSON.stringify({
					tokensIn: 10,
					tokensOut: 20,
					cacheWrites: 3,
					cacheReads: 1,
					cost: 0.12,
				}),
			},
			{
				ts: 2,
				type: "say",
				say: "subagent_usage",
				text: JSON.stringify({
					source: "subagents",
					tokensIn: 4,
					tokensOut: 8,
					cacheWrites: 2,
					cacheReads: 1,
					cost: 0.05,
				}),
			},
			{
				ts: 3,
				type: "say",
				say: "deleted_api_reqs",
				text: JSON.stringify({
					tokensIn: 6,
					tokensOut: 9,
					cacheWrites: 1,
					cacheReads: 0,
					cost: 0.03,
				}),
			},
		]

		const metrics = getApiMetrics(messages)

		assert.equal(metrics.totalTokensIn, 20)
		assert.equal(metrics.totalTokensOut, 37)
		assert.equal(metrics.totalCacheWrites, 6)
		assert.equal(metrics.totalCacheReads, 2)
		assert.ok(Math.abs(metrics.totalCost - 0.2) < 1e-9)
	})

	it("ignores malformed usage payloads", () => {
		const messages: ClineMessage[] = [
			{
				ts: 1,
				type: "say",
				say: "subagent_usage",
				text: "{not-json",
			},
		]

		const metrics = getApiMetrics(messages)
		assert.equal(metrics.totalTokensIn, 0)
		assert.equal(metrics.totalTokensOut, 0)
		assert.equal(metrics.totalCost, 0)
	})
})

describe("getLastApiReqTotalTokens", () => {
	it("uses only the latest api_req_started payload", () => {
		const messages: ClineMessage[] = [
			{
				ts: 1,
				type: "say",
				say: "subagent_usage",
				text: JSON.stringify({
					source: "subagents",
					tokensIn: 100,
					tokensOut: 200,
				}),
			},
			{
				ts: 2,
				type: "say",
				say: "api_req_started",
				text: JSON.stringify({
					tokensIn: 11,
					tokensOut: 7,
					cacheWrites: 2,
					cacheReads: 3,
				}),
			},
		]

		const total = getLastApiReqTotalTokens(messages)
		assert.equal(total, 23)
	})

	it("does not double-count cached input for the pool/OpenAI shape", () => {
		const message: ClineMessage = {
			ts: 1,
			type: "say",
			say: "api_req_started",
			modelInfo: { providerId: "omniroute", modelId: "deepseek/deepseek-v4.1-flash-1017", mode: "act" },
			text: JSON.stringify({
				tokensIn: 98_585,
				tokensOut: 397,
				cacheWrites: 0,
				cacheReads: 89_344,
			}),
		}

		assert.equal(getApiReqContextTokens(message), 98_982)
	})

	it("adds cached input when the provider reports it separately", () => {
		const message: ClineMessage = {
			ts: 1,
			type: "say",
			say: "api_req_started",
			modelInfo: { providerId: "anthropic", modelId: "claude-sonnet-4.5", mode: "act" },
			text: JSON.stringify({
				tokensIn: 10_000,
				tokensOut: 500,
				cacheWrites: 2_000,
				cacheReads: 80_000,
			}),
		}

		assert.equal(getApiReqContextTokens(message), 92_500)
	})

	it("falls back to adding cache when provider metadata is unavailable", () => {
		const message: ClineMessage = {
			ts: 1,
			type: "say",
			say: "api_req_started",
			text: JSON.stringify({ tokensIn: 11, tokensOut: 7, cacheWrites: 2, cacheReads: 3 }),
		}

		assert.equal(getApiReqContextTokens(message), 23)
	})
})
