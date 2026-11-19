/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

const { navigateToSettings, useCloud } = vi.hoisted(() => ({
	navigateToSettings: vi.fn(),
	useCloud: vi.fn(),
}))

vi.mock("@/context/ExtensionStateContext", () => ({
	useExtensionState: () => ({ navigateToSettings }),
}))

vi.mock("@/custom/cloud/useCloud", () => ({ useCloud }))

import { RetryExhaustedOptions } from "../RetryExhaustedOptions"

const cloudState = (plan: string, ready = true) =>
	useCloud.mockReturnValue({
		state: { plan, signedIn: plan !== "free", email: undefined },
		ready,
	})

describe("RetryExhaustedOptions", () => {
	it("offers more keys and Cloud plans on the free plan", () => {
		cloudState("free")
		render(<RetryExhaustedOptions />)

		fireEvent.click(screen.getByText("Add another key"))
		expect(navigateToSettings).toHaveBeenCalledWith("omniroute")

		const cloudLink = screen.getByText("VdevAI Cloud plans").closest("a")
		expect(cloudLink).toHaveAttribute("href", "https://app.vdevai.com/plans")
	})

	it("does not offer Cloud to a paid user", () => {
		cloudState("pro")
		render(<RetryExhaustedOptions />)

		expect(screen.getByText("Add another key")).toBeInTheDocument()
		expect(screen.queryByText("VdevAI Cloud plans")).not.toBeInTheDocument()
	})

	it("waits for the plan lookup before showing the Cloud option", () => {
		cloudState("free", false)
		render(<RetryExhaustedOptions />)

		expect(screen.queryByText("VdevAI Cloud plans")).not.toBeInTheDocument()
	})
})
