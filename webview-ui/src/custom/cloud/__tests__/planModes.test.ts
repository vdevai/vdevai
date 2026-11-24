import { describe, expect, it } from "vitest"
import { getAvailableModes, PLAN_MODES, reconcileCloudPlans } from "../planModes"

describe("cloud plan routing modes", () => {
	it("gives AI-AUTO and DEEP to Pro, AUTO only to Free", () => {
		expect(PLAN_MODES.pro).toEqual(["auto", "deep"])
		expect(PLAN_MODES.free).toEqual(["auto"])
	})

	it("intersects the server catalog with the plan entitlement", () => {
		expect(getAvailableModes("pro", ["auto", "deep"])).toEqual(["auto", "deep"])
		expect(getAvailableModes("pro", ["auto"])).toEqual(["auto"])
		expect(getAvailableModes("free", ["auto", "deep"])).toEqual(["auto"])
	})

	it("offers AI-AUTO on the free trial", () => {
		expect(getAvailableModes("free")).toEqual(["auto"])
		expect(getAvailableModes(undefined, ["auto"])).toEqual(["auto"])
	})

	it("falls back to the plan entitlement when the server sends no modes", () => {
		expect(getAvailableModes("pro")).toEqual(["auto", "deep"])
	})

	it("keeps retired plan ids working for cached profiles", () => {
		expect(getAvailableModes("starter")).toEqual(["auto"])
		expect(getAvailableModes("max")).toEqual(["auto", "deep"])
	})
})

describe("cloud plan catalog reconciliation", () => {
	it("collapses an older API catalog to Free and the $7.99 Pro plan", () => {
		const { plans, stale } = reconcileCloudPlans([
			{
				id: "free",
				label: "Free",
				priceUsd: 0,
				modes: [],
				manualOverride: false,
				devices: 1,
				concurrency: 0,
				contextCapTokens: 0,
			},
			{
				id: "starter",
				label: "Starter",
				priceUsd: 6.99,
				modes: ["auto"],
				manualOverride: false,
				devices: 1,
				concurrency: 1,
				contextCapTokens: 96_000,
			},
			{
				id: "pro",
				label: "Pro",
				priceUsd: 9.99,
				modes: ["auto"],
				manualOverride: false,
				devices: 2,
				concurrency: 2,
				contextCapTokens: 200_000,
			},
			{
				id: "max",
				label: "Max",
				priceUsd: 19.99,
				modes: ["auto", "deep"],
				manualOverride: true,
				devices: 3,
				concurrency: 4,
				contextCapTokens: 400_000,
			},
		])
		expect(stale).toBe(true)
		expect(plans.map((plan) => plan.id)).toEqual(["free", "pro"])
		expect(plans[1]).toMatchObject({ priceUsd: 7.99, modes: ["auto", "deep"], devices: 1, concurrency: 1 })
	})

	it("passes a current catalog through untouched", () => {
		const current = [
			{
				id: "free",
				label: "Free (BYOK)",
				priceUsd: 0,
				modes: [],
				manualOverride: false,
				devices: 1,
				concurrency: 0,
				contextCapTokens: 0,
			},
			{
				id: "pro",
				label: "Pro",
				priceUsd: 7.99,
				modes: ["auto", "deep"],
				manualOverride: true,
				devices: 1,
				concurrency: 1,
				contextCapTokens: 160_000,
			},
		]
		const { plans, stale } = reconcileCloudPlans(current)
		expect(stale).toBe(false)
		expect(plans).toEqual(current)
	})
})
