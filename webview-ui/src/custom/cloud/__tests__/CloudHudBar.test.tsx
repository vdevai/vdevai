/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
	provider: "vdevai-cloud",
	setRoutingMode: vi.fn(async () => undefined),
	modes: ["auto"] as string[],
	state: {
		signedIn: true,
		plan: "free",
		routingMode: "auto",
		manualModel: "",
		manualModels: [],
		usage: { fiveHour: { percent: 0 } },
	},
}))

vi.mock("@/context/ExtensionStateContext", () => ({
	useExtensionState: () => ({
		mode: "act",
		apiConfiguration: {
			planModeApiProvider: mocks.provider,
			actModeApiProvider: mocks.provider,
		},
	}),
}))

vi.mock("@/custom/cloud/useCloud", () => ({
	useCloud: () => ({ state: mocks.state, busy: false, setRoutingMode: mocks.setRoutingMode }),
	getAvailableModes: () => mocks.modes,
}))

import { CloudHudBar } from "../CloudHudBar"

describe("CloudHudBar", () => {
	beforeEach(() => {
		mocks.provider = "vdevai-cloud"
		mocks.modes = ["auto"]
		mocks.state.routingMode = "auto"
		mocks.setRoutingMode.mockClear()
	})

	it("shows the sprint meter and AI-AUTO/DEEP when Cloud is the selected provider", () => {
		render(<CloudHudBar />)

		expect(screen.getByText("Cloud")).toBeInTheDocument()
		expect(screen.getByText("AI-AUTO")).toBeInTheDocument()
		expect(screen.getByText("5h 0%")).toBeInTheDocument()
	})

	it("stays hidden for a signed-in user who selected VdevAI Key Rotation", () => {
		mocks.provider = "omniroute"

		const { container } = render(<CloudHudBar />)

		expect(container).toBeEmptyDOMElement()
		expect(screen.queryByText("AI-AUTO")).not.toBeInTheDocument()
	})

	it("asks before switching the HUD to DEEP", () => {
		mocks.modes = ["auto", "deep"]

		render(<CloudHudBar />)
		fireEvent.click(screen.getByRole("button", { name: "DEEP" }))

		expect(mocks.setRoutingMode).not.toHaveBeenCalled()
		expect(screen.getByTestId("deep-mode-confirm")).toBeInTheDocument()

		fireEvent.click(screen.getByRole("button", { name: "Switch to DEEP" }))

		expect(mocks.setRoutingMode).toHaveBeenCalledWith("deep")
	})

	it("stays hidden while signed out", () => {
		mocks.state.signedIn = false
		try {
			const { container } = render(<CloudHudBar />)
			expect(container).toBeEmptyDOMElement()
		} finally {
			mocks.state.signedIn = true
		}
	})
})
