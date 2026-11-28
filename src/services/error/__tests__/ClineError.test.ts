import { describe, it } from "mocha"
import "should"
import { ClineError, ClineErrorType } from "../ClineError"

describe("ClineError", () => {
	describe("getErrorType", () => {
		it("should return QuotaExceeded when code is INFERENCE_CAP_ERROR", () => {
			const err = new ClineError({ message: "Inference cap reached", code: "INFERENCE_CAP_ERROR" })
			ClineError.getErrorType(err)!.should.equal(ClineErrorType.QuotaExceeded)
		})

		it("treats 401/403 as auth", () => {
			ClineError.getErrorType(new ClineError({ message: "nope", status: 401 }))!.should.equal(ClineErrorType.Auth)
			ClineError.getErrorType(new ClineError({ message: "nope", status: 403 }))!.should.equal(ClineErrorType.Auth)
		})

		it("does not treat 402 payment-required as an auth failure", () => {
			// Regression: every status in 401..428 was classified as auth, so a
			// spent Cloud ledger (402 QUOTA_EXCEEDED) hid the upgrade/retry card.
			const err = new ClineError({
				message: "Your 10 free VdevAI Credits are used up.",
				status: 402,
				code: "QUOTA_EXCEEDED",
			})
			const typed = ClineError.getErrorType(err)
			;(typed === undefined).should.equal(true)
		})
	})
})
