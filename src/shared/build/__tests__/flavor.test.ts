import { expect } from "chai"
import { describe, it } from "mocha"
import { BUILD_FLAVOR, checkCheckoutMode, checkoutModeOf, endpointsForFlavor, FLAVOR_ENDPOINTS, IS_DEV_BUILD } from "../flavor"

describe("build flavor", () => {
	it("defaults to prod when no flavor was injected", () => {
		// mocha/tsc never define __VDEVAI_FLAVOR__, so an unset flavor must not
		// silently fall back to dev endpoints.
		expect(BUILD_FLAVOR).to.equal("prod")
		expect(IS_DEV_BUILD).to.equal(false)
	})

	it("keeps the two flavors on separate backends", () => {
		expect(FLAVOR_ENDPOINTS.dev.cloudBaseUrl).to.not.equal(FLAVOR_ENDPOINTS.prod.cloudBaseUrl)
		expect(FLAVOR_ENDPOINTS.dev.paymentsMode).to.equal("test")
		expect(FLAVOR_ENDPOINTS.prod.paymentsMode).to.equal("live")
		// A shipped build must never point at a throw-away host.
		expect(FLAVOR_ENDPOINTS.prod.cloudBaseUrl.startsWith("https://")).to.equal(true)
		expect(FLAVOR_ENDPOINTS.prod.cloudAppUrl.startsWith("https://")).to.equal(true)
	})

	it("applies the dev base URL override only to the dev flavor", () => {
		const dev = endpointsForFlavor("dev", "http://10.0.2.2:8787/")
		expect(dev.cloudBaseUrl).to.equal("http://10.0.2.2:8787")
		// A trailing slash would produce `//v1/me` in every request.
		expect(dev.cloudAppUrl).to.equal(FLAVOR_ENDPOINTS.dev.cloudAppUrl)

		const prod = endpointsForFlavor("prod", "http://10.0.2.2:8787")
		expect(prod.cloudBaseUrl).to.equal(FLAVOR_ENDPOINTS.prod.cloudBaseUrl)
	})
})

describe("checkout mode tripwire", () => {
	it("reads the Dodo mode off the checkout host", () => {
		expect(checkoutModeOf("https://test.checkout.dodopayments.com/abc")).to.equal("test")
		expect(checkoutModeOf("https://checkout.dodopayments.com/abc")).to.equal("live")
		expect(checkoutModeOf("https://buy.stripe.com/abc")).to.equal("unknown")
		expect(checkoutModeOf("not a url")).to.equal("unknown")
	})

	it("accepts a test checkout for a dev build and a live one for prod", () => {
		expect(checkCheckoutMode("https://test.checkout.dodopayments.com/abc", "dev").level).to.equal("ok")
		expect(checkCheckoutMode("https://checkout.dodopayments.com/abc", "prod").level).to.equal("ok")
	})

	it("warns when a production build opens a test checkout", () => {
		// Regression: the published build pointed at a backend using dodo_test_*
		// keys, so payments succeeded in Dodo but the plan never activated.
		const check = checkCheckoutMode("https://test.checkout.dodopayments.com/abc", "prod")
		expect(check.ok).to.equal(false)
		expect(check.level).to.equal("warn")
		expect(check.actual).to.equal("test")
		expect(check.expected).to.equal("live")
		expect(check.message).to.contain("test-mode Dodo keys")
	})

	it("warns when a dev build opens a live checkout", () => {
		const check = checkCheckoutMode("https://checkout.dodopayments.com/abc", "dev")
		expect(check.ok).to.equal(false)
		expect(check.message).to.contain("real payment")
	})

	it("stays quiet for providers that are not Dodo", () => {
		const check = checkCheckoutMode("https://buy.stripe.com/abc", "prod")
		expect(check.level).to.equal("ok")
		expect(check.actual).to.equal("unknown")
	})
})
