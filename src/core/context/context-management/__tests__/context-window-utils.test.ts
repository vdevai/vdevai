import { getMaxAllowedSizeForContextWindow } from "@shared/contextWindow"
import { expect } from "chai"
import { describe, it } from "mocha"
import { getContextWindowInfo } from "../context-window-utils"

function createMockApi(contextWindow?: number) {
	return {
		getModel: () => ({
			id: "mock-model",
			info: contextWindow ? { contextWindow } : {},
		}),
	} as any
}

describe("getContextWindowInfo (Cline-compatible buffers)", () => {
	it("uses Cline's 200K buffer (40K reserved)", () => {
		expect(getContextWindowInfo(createMockApi(200_000))).to.deep.equal({
			contextWindow: 200_000,
			maxAllowedSize: 160_000,
		})
	})

	it("uses Cline's 128K buffer (30K reserved)", () => {
		expect(getContextWindowInfo(createMockApi(128_000))).to.deep.equal({
			contextWindow: 128_000,
			maxAllowedSize: 98_000,
		})
	})

	it("uses Cline's 64K buffer (27K reserved)", () => {
		expect(getContextWindowInfo(createMockApi(64_000))).to.deep.equal({
			contextWindow: 64_000,
			maxAllowedSize: 37_000,
		})
	})

	it("uses max(window - 40K, 80% of window) for other sizes", () => {
		expect(getContextWindowInfo(createMockApi(500_000)).maxAllowedSize).to.equal(460_000)
		expect(getContextWindowInfo(createMockApi(32_000)).maxAllowedSize).to.equal(25_600)
	})

	it("defaults to 128K when the model does not report a window", () => {
		expect(getContextWindowInfo(createMockApi())).to.deep.equal({
			contextWindow: 128_000,
			maxAllowedSize: 98_000,
		})
	})

	it("shares the same buffer math with the UI helper", () => {
		expect(getMaxAllowedSizeForContextWindow(200_000)).to.equal(160_000)
		expect(getMaxAllowedSizeForContextWindow(128_000)).to.equal(98_000)
		expect(getMaxAllowedSizeForContextWindow(64_000)).to.equal(37_000)
	})
})
