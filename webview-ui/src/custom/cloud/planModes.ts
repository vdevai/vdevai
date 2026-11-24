/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

/**
 * Routing modes included per plan.
 *
 * Pro includes both AI-AUTO and DEEP. Starter and Max are retired ids kept
 * only so a cached profile cannot briefly hide a mode; the server normalizes
 * them to Pro.
 */
export const PLAN_MODES: Record<string, string[]> = {
	// Free keeps BYOK/local forever and adds AUTO-only access while the one-time
	// GitHub-gated trial credits last.
	free: ["auto"],
	pro: ["auto", "deep"],
	starter: ["auto"],
	max: ["auto", "deep"],
}

/** Intersects the server-offered modes with the local plan entitlement. */
export function getAvailableModes(plan: string | undefined, serverModes?: string[]): string[] {
	const allowed = PLAN_MODES[plan ?? "free"] ?? []
	const offered = serverModes?.length ? serverModes : allowed
	return offered.filter((mode) => allowed.includes(mode))
}

/**
 * Canonical display catalog for the single-plan product. The server remains
 * authoritative for entitlements, but the client must never render retired
 * plan ids (or a stale price) from an older API deployment.
 */
export interface CloudPlanDisplay {
	id: string
	label: string
	priceUsd: number
	modes: string[]
	manualOverride: boolean
	devices: number
	concurrency: number
	contextCapTokens: number
}

export const CURRENT_CLOUD_PLANS: CloudPlanDisplay[] = [
	{
		id: "free",
		label: "Free",
		priceUsd: 0,
		modes: ["auto"],
		manualOverride: false,
		devices: 1,
		concurrency: 1,
		contextCapTokens: 64_000,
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

/**
 * Drops retired plans (Starter/Max) and flags an older API deployment so the
 * settings UI can avoid checkout at a price/entitlement the server no longer
 * matches. A current catalog is passed through untouched.
 */
export function reconcileCloudPlans(plans: CloudPlanDisplay[]): { plans: CloudPlanDisplay[]; stale: boolean } {
	const pro = plans.find((plan) => plan.id === "pro")
	const stale =
		plans.some((plan) => plan.id === "starter" || plan.id === "max") ||
		!pro ||
		pro.priceUsd !== 7.99 ||
		!pro.modes.includes("deep") ||
		pro.devices !== 1 ||
		pro.concurrency !== 1

	if (stale) {
		return { plans: CURRENT_CLOUD_PLANS, stale: true }
	}
	return { plans: plans.filter((plan) => plan.id === "free" || plan.id === "pro"), stale: false }
}
