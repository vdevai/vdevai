import { describe, expect, it } from "vitest"
import { getCommandStatusText } from "../CommandOutputRow"

describe("command status badge", () => {
	it("names the real state instead of the old catch-all", () => {
		expect(getCommandStatusText(true, false, false)).toBe("Running")
		expect(getCommandStatusText(false, true, false)).toBe("Pending")
		expect(getCommandStatusText(false, false, true)).toBe("Completed")
	})

	it("says 'Not yet run' for a suggested command, not 'Skipped'", () => {
		// Regression: the completion's suggested verification command showed
		// "Skipped" next to "Task Completed", reading like leftover work.
		expect(getCommandStatusText(false, false, false, true)).toBe("Not yet run")
		expect(getCommandStatusText(false, false, false)).toBe("Not yet run")
	})
})
