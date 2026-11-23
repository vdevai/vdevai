import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({ value: {} as Record<string, unknown> }))

vi.mock("../useProjectIntelligence", () => ({
	useProjectIntelligence: () => state.value,
}))

import { PiInitBanner } from "../PiInitBanner"

const initialize = vi.fn()
const dismissBanner = vi.fn()

describe("PiInitBanner", () => {
	beforeEach(() => {
		initialize.mockClear()
		dismissBanner.mockClear()
		state.value = { showBanner: true, initialize, dismissBanner, error: undefined }
	})

	it("offers Initialize and Dismiss without running anything on mount", () => {
		render(<PiInitBanner />)

		expect(screen.getByText("Initialize Project Intelligence")).toBeTruthy()
		expect(screen.getByText(/Index repository architecture/)).toBeTruthy()
		expect(initialize).not.toHaveBeenCalled()

		fireEvent.click(screen.getByText("Initialize"))
		expect(initialize).toHaveBeenCalledWith({ refresh: false })
	})

	it("dismisses on both Dismiss and the close button", () => {
		render(<PiInitBanner />)

		fireEvent.click(screen.getByText("Dismiss"))
		expect(dismissBanner).toHaveBeenCalledTimes(1)

		fireEvent.click(screen.getByLabelText("Dismiss Project Intelligence banner"))
		expect(dismissBanner).toHaveBeenCalledTimes(2)
	})

	it("renders nothing when it should not be shown", () => {
		state.value = { showBanner: false, initialize, dismissBanner, error: undefined }
		const { container } = render(<PiInitBanner />)
		expect(container.firstChild).toBeNull()
	})

	it("surfaces initialization errors inline", () => {
		state.value = { showBanner: true, initialize, dismissBanner, error: "Finish the current task first" }
		render(<PiInitBanner />)
		expect(screen.getByText("Finish the current task first")).toBeTruthy()
	})
})
