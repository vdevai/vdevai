import { expect } from "chai"
import { checkContextWindowExceededError } from "../context-error-handling"

describe("checkContextWindowExceededError", () => {
	it("detects OpenRouter context errors using structured status", () => {
		const error = Object.assign(
			new Error("This endpoint's maximum context length is 204800 tokens. However, you requested about 244027 tokens."),
			{
				status: 400,
			},
		)

		expect(checkContextWindowExceededError(error)).to.equal(true)
	})

	it("detects OpenRouter JSON-encoded status + context length errors", () => {
		const error = new Error(
			'OpenRouter Mid-Stream Error: {"status":400,"message":"This endpoint\'s maximum context length is 200000 tokens"}',
		)

		expect(checkContextWindowExceededError(error)).to.equal(true)
	})

	it("does not classify unrelated 400 errors as context window failures", () => {
		const error = new Error("OpenRouter API Error 400: Invalid API key")

		expect(checkContextWindowExceededError(error)).to.equal(false)
	})

	it("detects the VdevAI Cloud 413 CONTEXT_TOO_LARGE rejection", () => {
		const error = Object.assign(
			new Error(
				'{"message":"413 This request is ~312313 tokens; your plan allows 64000.","status":413,"code":"CONTEXT_TOO_LARGE","modelId":"vdev-auto"}',
			),
			{ status: 413, code: "CONTEXT_TOO_LARGE" },
		)

		expect(checkContextWindowExceededError(error)).to.equal(true)
	})

	it("detects CONTEXT_TOO_LARGE when only the serialized body carries it", () => {
		const error = new Error(
			'413 {"message":"This request is ~70000 tokens; your plan allows 64000.","status":413,"code":"CONTEXT_TOO_LARGE"}',
		)

		expect(checkContextWindowExceededError(error)).to.equal(true)
	})

	it("detects a plain 413 token-over-limit message", () => {
		const error = Object.assign(new Error("This request is ~70000 tokens; your plan allows 64000."), { status: 413 })

		expect(checkContextWindowExceededError(error)).to.equal(true)
	})

	it("does not treat other 413 payload errors as context failures", () => {
		const error = Object.assign(new Error("Request entity too large"), { status: 413 })

		expect(checkContextWindowExceededError(error)).to.equal(false)
	})
})
