/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

/**
 * Build flavor: which backend this bundle is allowed to talk to.
 *
 * `dev`  -> the local/dev backend, which must be running Dodo in **test** mode.
 * `prod` -> api.vdevai.com, which must be running Dodo in **live** mode.
 *
 * The value is substituted at bundle time: esbuild injects `__VDEVAI_FLAVOR__`
 * for the extension, Vite does the same for the webview, both from the
 * `VDEVAI_FLAVOR` environment variable. Under tsc/mocha/vitest the identifier is
 * declared but never defined, so the fallback is `prod` — forgetting to set a
 * flavor can never silently ship dev endpoints.
 *
 * Why this exists: a checkout created by a test-mode key looks exactly like a
 * successful payment (receipt, subscription, `status: succeeded`) but moves no
 * money, and its webhook never reaches production. Baking the flavor in makes
 * that mismatch a loud warning instead of a support ticket.
 */
import rawFlavors from "./flavors.json"

declare const __VDEVAI_FLAVOR__: string | undefined

export type BuildFlavor = "dev" | "prod"
/** Dodo environment the backend is expected to use. */
export type PaymentsMode = "test" | "live"
export type CheckoutMode = PaymentsMode | "unknown"

export const BUILD_FLAVOR: BuildFlavor = typeof __VDEVAI_FLAVOR__ !== "undefined" && __VDEVAI_FLAVOR__ === "dev" ? "dev" : "prod"

export const IS_DEV_BUILD = BUILD_FLAVOR === "dev"

export interface FlavorEndpoints {
	/** Base URL of the Cloud API (`/v1/*`). */
	cloudBaseUrl: string
	/** Dashboard origin used for upgrade / billing links. */
	cloudAppUrl: string
	/** Payments environment the backend behind `cloudBaseUrl` must use. */
	paymentsMode: PaymentsMode
}

/** Defaults live in flavors.json so the build scripts can read the same table. */
export const FLAVOR_ENDPOINTS: Record<BuildFlavor, FlavorEndpoints> = {
	dev: { ...rawFlavors.dev, paymentsMode: "test" },
	prod: { ...rawFlavors.prod, paymentsMode: "live" },
}

/**
 * Endpoints for a flavor, with an optional dev-only base URL override (a VM
 * running the API on another host, e.g. `http://10.0.2.2:8787`). The override is
 * ignored for `prod` on purpose.
 */
export function endpointsForFlavor(flavor: BuildFlavor, devBaseUrlOverride?: string): FlavorEndpoints {
	const base = FLAVOR_ENDPOINTS[flavor]
	const override = flavor === "dev" ? devBaseUrlOverride?.trim().replace(/\/$/, "") : undefined
	return override ? { ...base, cloudBaseUrl: override } : base
}

/** Dodo encodes the mode in the checkout host: test.checkout.… vs checkout.… */
export function checkoutModeOf(url: string): CheckoutMode {
	try {
		const host = new URL(url).hostname.toLowerCase()
		if (host === "test.checkout.dodopayments.com") return "test"
		if (host === "checkout.dodopayments.com") return "live"
		return "unknown"
	} catch {
		return "unknown"
	}
}

export interface CheckoutModeCheck {
	ok: boolean
	/** "warn" only when a real mismatch is detected. */
	level: "ok" | "warn"
	expected: PaymentsMode
	actual: CheckoutMode
	message: string
}

/**
 * Tripwire for the "paid in test mode but the plan stayed Free" incident: the
 * flavor says which payment environment the backend should be in, so compare it
 * with the checkout URL before opening the browser.
 */
export function checkCheckoutMode(url: string, flavor: BuildFlavor = BUILD_FLAVOR): CheckoutModeCheck {
	const expected = FLAVOR_ENDPOINTS[flavor].paymentsMode
	const actual = checkoutModeOf(url)
	if (actual === "unknown") {
		return {
			ok: true,
			level: "ok",
			expected,
			actual,
			message: `Checkout host not recognised (${url}); cannot verify the ${expected} payment mode.`,
		}
	}
	if (actual === expected) {
		return {
			ok: true,
			level: "ok",
			expected,
			actual,
			message:
				expected === "test"
					? "Checkout is in test mode, which matches this dev build (no money moves)."
					: "Checkout is in live mode, which matches this production build.",
		}
	}
	return {
		ok: false,
		level: "warn",
		expected,
		actual,
		message:
			expected === "test"
				? "This dev build opened a LIVE checkout: the backend is using live Dodo keys, so a real payment will be charged. Point the dev backend at dodo_test_* keys."
				: "This production build opened a TEST checkout: the backend is using test-mode Dodo keys, so the payment will not move money and the plan will never activate. Set the live keys and the live webhook secret.",
	}
}
