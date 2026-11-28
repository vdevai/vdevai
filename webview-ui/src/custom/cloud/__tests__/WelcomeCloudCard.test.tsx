import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

vi.mock("@/context/ExtensionStateContext", () => ({
	useExtensionState: () => ({ navigateToSettings: () => {}, ollamaEnabled: false }),
}))

vi.mock("@/custom/omniroute/useOmniRoute", () => ({
	useOmniRoute: () => ({
		keys: [
			{ id: "1", provider: "groq", order: 1 },
			{ id: "2", provider: "gemini", order: 2 },
		],
	}),
}))

import type { CloudState } from "@shared/proto/cline/cloud"
import { LiveFailoverCard } from "../LiveFailoverCard"
import { WelcomeCloudCard } from "../WelcomeCloudCard"
import { WelcomeUsageCard } from "../WelcomeUsageCard"

const freeState = {
	signedIn: true,
	email: "mvenkat.tvs@gmail.com",
	plan: "free",
	routingMode: "auto",
	usage: {
		plan: "free",
		fiveHour: undefined,
		weekly: undefined,
		monthly: undefined,
		topupBalanceUsd: 0,
		topupPurchasedUsd: 0,
		topupUsedUsd: 0,
		trialEnabled: true,
		trialClaimed: true,
		trialGrantedCredits: 10,
		trialRemainingCredits: 7,
		trialDailyRemainingUsd: 0.4,
		trialContextCapTokens: 64000,
	},
	manualModels: [],
	manualModel: "",
} as unknown as CloudState

describe("welcome screen active-provider cards", () => {
	it("shows the signed-in identity and plan on the active Cloud card", () => {
		render(<WelcomeCloudCard state={freeState} />)

		expect(screen.getByTestId("welcome-cloud-card")).toBeInTheDocument()
		expect(screen.getByText("Active")).toBeInTheDocument()
		expect(screen.getByText(/Welcome, mvenkat\.tvs/)).toBeInTheDocument()
		expect(screen.getByText(/Signed in as mvenkat\.tvs@gmail\.com/)).toBeInTheDocument()
		expect(screen.getByText(/Free · 10 one-time credits · AI-AUTO/)).toBeInTheDocument()
		// Usage belongs to Settings → Plan & Usage, not the home card.
		expect(screen.queryByText(/5-hour sprint/i)).not.toBeInTheDocument()
		expect(screen.queryByText(/Free credits/i)).not.toBeInTheDocument()
	})

	it("collapses and restores the account details on the Cloud card", () => {
		render(<WelcomeCloudCard state={freeState} />)

		expect(screen.getByTestId("welcome-cloud-email")).toBeInTheDocument()
		fireEvent.click(screen.getByRole("button", { name: "Collapse account details" }))
		expect(screen.queryByTestId("welcome-cloud-email")).not.toBeInTheDocument()
		expect(screen.getByText(/Welcome, mvenkat\.tvs/)).toBeInTheDocument()
		fireEvent.click(screen.getByRole("button", { name: "Expand account details" }))
		expect(screen.getByTestId("welcome-cloud-email")).toBeInTheDocument()
	})

	it("collapses the free rotation while Cloud is active, and can be expanded", () => {
		const { container } = render(<LiveFailoverCard minimized />)

		expect(screen.getByTestId("live-failover-minimized")).toBeInTheDocument()
		expect(screen.getByText(/Paused while VdevAI Cloud is active/i)).toBeInTheDocument()
		// The full failover chain is not rendered until the user asks for it.
		expect(screen.queryByText("Live Failover Chain")).not.toBeInTheDocument()
		expect(container.textContent).toContain("2 keys ready")

		// A single chevron expands it — no separate "Show" label any more.
		fireEvent.click(screen.getByRole("button", { name: "Expand free rotation" }))
		expect(screen.getByText("Live Failover Chain")).toBeInTheDocument()
		expect(screen.queryByTestId("live-failover-minimized")).not.toBeInTheDocument()

		// …and the same control collapses it again.
		fireEvent.click(screen.getByRole("button", { name: "Collapse free rotation" }))
		const collapsed = screen.getByTestId("live-failover-minimized")
		expect(collapsed.textContent ?? "").toContain("Paused while VdevAI Cloud is active")
		expect(collapsed.textContent ?? "").toContain("2 keys ready")
	})

	it("keeps the full rotation card when no cloud flag is passed", () => {
		render(<LiveFailoverCard />)

		expect(screen.getByText("Live Failover Chain")).toBeInTheDocument()
		expect(screen.queryByTestId("live-failover-minimized")).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Collapse free rotation" })).toBeInTheDocument()
	})

	it("shows identity and plan on the paid card without usage metres", () => {
		const proState = {
			...freeState,
			plan: "pro",
			usage: {
				...freeState.usage,
				plan: "pro",
				fiveHour: { percent: 2, usedUsd: 0.02, limitUsd: 0.75, remainingUsd: 0.73, resetAt: "" },
				monthly: { percent: 1, usedUsd: 0.05, limitUsd: 2.84, remainingUsd: 2.79, resetAt: "" },
				topupBalanceUsd: 1.72,
			},
		} as unknown as CloudState

		render(<WelcomeUsageCard plan={{ id: "pro", label: "Pro", priceUsd: 7.99 } as never} state={proState} />)

		expect(screen.getByTestId("welcome-usage-card")).toBeInTheDocument()
		expect(screen.getByText(/Welcome, mvenkat\.tvs/)).toBeInTheDocument()
		expect(screen.getByText(/Signed in as mvenkat\.tvs@gmail\.com/)).toBeInTheDocument()
		expect(screen.getByText(/Pro · \$7\.99\/mo · 1,000 Credits\/mo/)).toBeInTheDocument()
		expect(screen.getByRole("button", { name: /Manage plan/ })).toBeInTheDocument()
		// Usage metres moved to Settings → Plan & Usage.
		expect(screen.queryByText("5-hour sprint")).not.toBeInTheDocument()
		expect(screen.queryByText("This month")).not.toBeInTheDocument()

		fireEvent.click(screen.getByRole("button", { name: "Collapse account details" }))
		expect(screen.queryByTestId("welcome-usage-email")).not.toBeInTheDocument()
		fireEvent.click(screen.getByRole("button", { name: "Expand account details" }))
		expect(screen.getByTestId("welcome-usage-email")).toBeInTheDocument()
	})
})
