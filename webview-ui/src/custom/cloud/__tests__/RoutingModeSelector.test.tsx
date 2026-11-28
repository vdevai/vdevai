/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { RoutingModeSelector } from "../RoutingModeSelector"

const ALL_MODES = ["auto", "deep"]

describe("RoutingModeSelector", () => {
	it("asks before switching AI-AUTO → DEEP", () => {
		const onChange = vi.fn()
		render(<RoutingModeSelector availableModes={ALL_MODES} onChange={onChange} value="auto" />)

		fireEvent.click(screen.getByRole("button", { name: "DEEP" }))

		// Nothing changes until the confirmation is accepted.
		expect(onChange).not.toHaveBeenCalled()
		expect(screen.getByTestId("deep-mode-confirm")).toBeInTheDocument()

		fireEvent.click(screen.getByRole("button", { name: "Switch to DEEP" }))

		expect(onChange).toHaveBeenCalledWith("deep")
	})

	it("keeps AI-AUTO when the confirmation is dismissed", () => {
		const onChange = vi.fn()
		render(<RoutingModeSelector availableModes={ALL_MODES} onChange={onChange} value="auto" />)

		fireEvent.click(screen.getByRole("button", { name: "DEEP" }))
		fireEvent.click(screen.getByRole("button", { name: "Stay on AI-AUTO" }))

		expect(onChange).not.toHaveBeenCalled()
		expect(screen.queryByTestId("deep-mode-confirm")).not.toBeInTheDocument()
	})

	it("switches DEEP → AI-AUTO without a prompt", () => {
		const onChange = vi.fn()
		render(<RoutingModeSelector availableModes={ALL_MODES} onChange={onChange} value="deep" />)

		fireEvent.click(screen.getByRole("button", { name: "AI-AUTO" }))

		expect(onChange).toHaveBeenCalledWith("auto")
		expect(screen.queryByTestId("deep-mode-confirm")).not.toBeInTheDocument()
	})

	it("does not route through DEEP when the plan lacks it", () => {
		const onChange = vi.fn()
		render(<RoutingModeSelector availableModes={["auto"]} onChange={onChange} value="auto" />)

		fireEvent.click(screen.getByRole("button", { name: "DEEP" }))

		expect(onChange).not.toHaveBeenCalled()
		expect(screen.queryByTestId("deep-mode-confirm")).not.toBeInTheDocument()
	})
})
