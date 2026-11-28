import { expect } from "chai"
import { describe, it } from "mocha"
import { CLOUD_QUOTA_MESSAGE, formatCloudQuotaMessage, isCloudCreditsExhausted } from "../quotaMessage"

describe("cloud quota message formatting", () => {
	it("keeps a single copy when the server echoes the same sentence", () => {
		// Regression: the chat printed the upgrade sentence twice.
		const duplicated = `${CLOUD_QUOTA_MESSAGE} ${CLOUD_QUOTA_MESSAGE}`
		expect(formatCloudQuotaMessage(CLOUD_QUOTA_MESSAGE)).to.equal(CLOUD_QUOTA_MESSAGE)
		expect(formatCloudQuotaMessage(duplicated)).to.equal(CLOUD_QUOTA_MESSAGE)
	})

	it("keeps the server's extra detail without repeating our sentence", () => {
		const richer = `${CLOUD_QUOTA_MESSAGE} Your credits reset at 00:00 UTC.`
		const message = formatCloudQuotaMessage(richer)
		expect(message.startsWith(CLOUD_QUOTA_MESSAGE)).to.equal(true)
		expect(message).to.contain("Your credits reset at 00:00 UTC")
		expect(message.match(/VdevAI Credits are used up/g)?.length).to.equal(1, "only one copy of the base sentence")
	})

	it("appends genuinely new detail once", () => {
		const message = formatCloudQuotaMessage("Requested 12000 tokens")
		expect(message.startsWith(CLOUD_QUOTA_MESSAGE)).to.equal(true)
		expect(message).to.contain("Requested 12000 tokens")
	})

	it("returns the base copy when there is no detail", () => {
		expect(formatCloudQuotaMessage(undefined)).to.equal(CLOUD_QUOTA_MESSAGE)
		expect(formatCloudQuotaMessage("   ")).to.equal(CLOUD_QUOTA_MESSAGE)
	})
})

describe("isCloudCreditsExhausted", () => {
	it("recognises Cloud credit/quota failures", () => {
		expect(isCloudCreditsExhausted(CLOUD_QUOTA_MESSAGE)).to.equal(true)
		expect(isCloudCreditsExhausted('{"code":"QUOTA_EXCEEDED"}')).to.equal(true)
		expect(isCloudCreditsExhausted("Today's shared free trial pool is full")).to.equal(true)
	})

	it("does not treat third-party provider limits as a Cloud upgrade", () => {
		expect(isCloudCreditsExhausted("429 rate limit reached for gemini-2.5-flash")).to.equal(false)
		expect(isCloudCreditsExhausted("insufficient balance on deepseek")).to.equal(false)
		expect(isCloudCreditsExhausted(undefined)).to.equal(false)
	})
})
