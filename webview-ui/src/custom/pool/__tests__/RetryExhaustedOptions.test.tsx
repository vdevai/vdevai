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

	it("offers an upgrade (not another key) when the free credits are spent", () => {
		// Regression: a Cloud quota failure used to suggest "Add another key",
		// which is the wrong product: the user wanted managed routing.
		cloudState("free")
		render(
			<RetryExhaustedOptions errorText="Your 10 free VdevAI Credits are used up. Upgrade to Pro ($7.99/mo for 1,000 VdevAI Credits + DEEP mode) or connect your own BYOK key." />,
		)

		expect(screen.queryByText("Add another key")).not.toBeInTheDocument()
		expect(screen.getByTestId("retry-options-credits-exhausted")).toBeInTheDocument()
		expect(screen.getByText("VdevAI Cloud plans").closest("a")).toHaveAttribute("href", "https://app.vdevai.com/plans")

		fireEvent.click(screen.getByText("Change API provider"))
		expect(navigateToSettings).toHaveBeenCalledWith("api-config")
	})

	it("keeps the key option for non-Cloud failures", () => {
		cloudState("pro")
		render(<RetryExhaustedOptions errorText="429 rate limit reached — try again later" />)

		expect(screen.getByText("Add another key")).toBeInTheDocument()
		expect(screen.queryByTestId("retry-options-credits-exhausted")).not.toBeInTheDocument()
	})
})
