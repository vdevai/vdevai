import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({ value: {} as Record<string, unknown> }))
const updateSetting = vi.hoisted(() => vi.fn())
const initialize = vi.hoisted(() => vi.fn())
const refresh = vi.hoisted(() => vi.fn())
const openFileRelativePath = vi.hoisted(() => vi.fn(() => Promise.resolve({})))
const navigateToSettings = vi.hoisted(() => vi.fn())

vi.mock("../useProjectIntelligence", () => ({
	useProjectIntelligence: () => state.value,
}))

vi.mock("@/components/settings/utils/settingsHandlers", () => ({ updateSetting }))

vi.mock("@/context/ExtensionStateContext", () => ({
	useExtensionState: () => ({ navigateToSettings }),
}))

vi.mock("@/services/grpc-client", () => ({
	FileServiceClient: { openFileRelativePath },
}))

import { PiStatusBadge } from "../PiStatusBadge"

const baseState = () => ({
	state: "active",
	label: "PI: Active",
	enabled: true,
	initialized: true,
	loading: false,
	error: undefined,
	initialize,
	refresh,
})

describe("PiStatusBadge", () => {
	beforeEach(() => {
		updateSetting.mockClear()
		initialize.mockClear()
		refresh.mockClear()
		openFileRelativePath.mockClear()
		navigateToSettings.mockClear()
		state.value = baseState()
	})

	it("renders the status label for each state", () => {
		const { rerender } = render(<PiStatusBadge />)
		expect(screen.getByTestId("pi-badge").textContent).toContain("PI: Active")

		state.value = { ...baseState(), state: "not_initialized", label: "PI: Not Initialized", initialized: false }
		rerender(<PiStatusBadge />)
		expect(screen.getByTestId("pi-badge").textContent).toContain("PI: Not Initialized")

		state.value = { ...baseState(), state: "off", label: "PI: Off", enabled: false }
		rerender(<PiStatusBadge />)
		expect(screen.getByTestId("pi-badge").textContent).toContain("PI: Off")
	})

	it("does not start indexing or mutate settings on mount", () => {
		render(<PiStatusBadge />)
		expect(screen.getByLabelText("Project Intelligence")).toBeTruthy()
		expect(initialize).not.toHaveBeenCalled()
		expect(updateSetting).not.toHaveBeenCalled()
		expect(openFileRelativePath).not.toHaveBeenCalled()
	})
})
