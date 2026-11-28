/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { DeepModeConfirm } from "../DeepModeConfirm"

describe("DeepModeConfirm", () => {
	it("renders nothing while closed", () => {
		const { container } = render(<DeepModeConfirm onCancel={vi.fn()} onConfirm={vi.fn()} open={false} />)

		expect(container).toBeEmptyDOMElement()
	})

	it("names the DEEP advantage and the higher credit burn", () => {
		render(<DeepModeConfirm onCancel={vi.fn()} onConfirm={vi.fn()} open={true} />)

		expect(screen.getByRole("dialog")).toBeInTheDocument()
		expect(screen.getByText("Switch to DEEP?", { exact: false })).toBeInTheDocument()
		expect(screen.getByText(/routes every step through/)).toBeInTheDocument()
		expect(screen.getByText(/frontier AI models/)).toBeInTheDocument()
		expect(screen.getByText(/consumes credits faster than AI-AUTO/)).toBeInTheDocument()
		expect(screen.getByText(/2×/)).toBeInTheDocument()
	})

	it("only switches after the user confirms", () => {
		const onConfirm = vi.fn()
		const onCancel = vi.fn()
		render(<DeepModeConfirm onCancel={onCancel} onConfirm={onConfirm} open={true} />)

		fireEvent.click(screen.getByRole("button", { name: "Stay on AI-AUTO" }))
		expect(onCancel).toHaveBeenCalledTimes(1)
		expect(onConfirm).not.toHaveBeenCalled()

		fireEvent.click(screen.getByRole("button", { name: "Switch to DEEP" }))
		expect(onConfirm).toHaveBeenCalledTimes(1)
	})

	it("cancels on Escape", () => {
		const onCancel = vi.fn()
		render(<DeepModeConfirm onCancel={onCancel} onConfirm={vi.fn()} open={true} />)

		fireEvent.keyDown(window, { key: "Escape" })

		expect(onCancel).toHaveBeenCalledTimes(1)
	})
})
