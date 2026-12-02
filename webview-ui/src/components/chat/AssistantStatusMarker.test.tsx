import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { AssistantStatusMarker } from "./AssistantStatusMarker"

describe("AssistantStatusMarker", () => {
	it("renders the completed tick", () => {
		const { container } = render(<AssistantStatusMarker streaming={false} />)

		const marker = screen.getByRole("img", { name: "Done" })
		expect(marker).toHaveClass("chat-row-assistant-status")
		expect(marker).toHaveAttribute("data-status", "done")
		expect(container.querySelector("svg")).toHaveClass("lucide-check", "chat-row-assistant-status__tick")
	})

	it("renders the streaming spinner", () => {
		const { container } = render(<AssistantStatusMarker streaming />)

		const marker = screen.getByRole("img", { name: "In progress" })
		expect(marker).toHaveClass("chat-row-assistant-status")
		expect(marker).toHaveAttribute("data-status", "streaming")
		expect(container.querySelector("svg")).toHaveClass("lucide-loader-circle", "chat-row-assistant-status__spinner")
	})
})
