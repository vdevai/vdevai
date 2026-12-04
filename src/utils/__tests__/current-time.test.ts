import { expect } from "chai"
import { describe, it } from "mocha"
import { formatCurrentTime, formatUtcOffset } from "../current-time"

describe("formatUtcOffset", () => {
	it("renders whole hours", () => {
		expect(formatUtcOffset(0)).to.equal("+00:00")
		expect(formatUtcOffset(-300)).to.equal("-05:00")
		expect(formatUtcOffset(120)).to.equal("+02:00")
	})

	it("renders half-hour and 45-minute zones instead of a fraction", () => {
		// Asia/Kolkata is +05:30; the previous formatter produced "5.5:00".
		expect(formatUtcOffset(330)).to.equal("+05:30")
		expect(formatUtcOffset(345)).to.equal("+05:45")
		expect(formatUtcOffset(-210)).to.equal("-03:30")
	})
})

describe("formatCurrentTime", () => {
	it("writes an unambiguous ISO date, weekday, clock and offset", () => {
		const now = new Date(2026, 11, 4, 10, 20, 30)
		expect(formatCurrentTime(now, "Asia/Kolkata", 330)).to.equal(
			"2026-12-04 (Friday) 10:20:30 (Asia/Kolkata, UTC+05:30)",
		)
	})

	it("never emits a day-first/month-first numeric date", () => {
		// 4 December must not be rendered as 4/12/2026, which models read as April 12.
		const rendered = formatCurrentTime(new Date(2026, 11, 4, 1, 2, 3), "UTC", 0)
		expect(rendered.startsWith("2026-12-04")).to.equal(true)
		expect(rendered).to.not.match(/\b4\/12\/2026\b/)
		expect(rendered.endsWith("(UTC, UTC+00:00)")).to.equal(true)
	})
})
