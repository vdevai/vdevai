/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
	claimTrial: vi.fn(async () => undefined),
	refresh: vi.fn(async () => undefined),
	state: {} as Record<string, any>,
}))

vi.mock("@/context/ExtensionStateContext", () => ({
	useExtensionState: () => ({
		mode: "act",
		apiConfiguration: { planModeApiProvider: "vdevai-cloud", actModeApiProvider: "vdevai-cloud" },
		navigateToSettings: vi.fn(),
	}),
}))

vi.mock("@/custom/cloud/useCloud", () => ({
	getAvailableModes: () => ["auto"],
	useCloud: () => ({
		state: mocks.state,
		plans: [],
		catalogStale: false,
		busy: false,
		error: undefined,
		startLogin: vi.fn(),
		signOut: vi.fn(),
		claimTrial: mocks.claimTrial,
		refresh: mocks.refresh,
		setRoutingMode: vi.fn(),
		setManualModel: vi.fn(),
		createCheckout: vi.fn(),
		createPortal: vi.fn(),
	}),
}))

import { CloudSection } from "../CloudSection"

function cloudState(usage: Record<string, any>) {
	return {
		signedIn: true,
		plan: "free",
		email: "mock.tester@example.com",
		routingMode: "auto",
		manualModel: "",
		manualModels: [],
		usage: {
			plan: "free",
			fiveHour: { percent: 0, requests: 0, usedUsd: 0, limitUsd: 0, remainingUsd: 0, resetAt: "" },
			monthly: { percent: 0, requests: 0, usedUsd: 0, limitUsd: 0, remainingUsd: 0, resetAt: "" },
			topupBalanceUsd: 0,
			...usage,
		},
	}
}

describe("CloudSection free-trial ledger", () => {
	beforeEach(() => {
		mocks.claimTrial.mockClear()
	})

	it("shows the claimed 10 free credits instead of a 0 balance", () => {
		mocks.state = cloudState({
			trialEnabled: true,
			trialClaimed: true,
			trialGrantedCredits: 10,
			trialRemainingCredits: 10,
			trialDailyRemainingUsd: 0.03,
			trialContextCapTokens: 64_000,
		})

		render(<CloudSection />)

		expect(screen.getByTestId("cloud-trial-card")).toBeInTheDocument()
		expect(screen.getByText("10 / 10 Credits")).toBeInTheDocument()
		expect(screen.getByText(/AI-AUTO only · 64,000 context/i)).toBeInTheDocument()
		expect(screen.queryByText("Claim 10 free credits")).not.toBeInTheDocument()
	})

	it("offers the claim when the trial exists but was not claimed", () => {
		mocks.state = cloudState({ trialEnabled: true, trialClaimed: false, trialGrantedCredits: 0 })

		render(<CloudSection />)

		expect(screen.getByText("Not claimed yet")).toBeInTheDocument()
		screen.getByText("Claim 10 free credits").click()
		expect(mocks.claimTrial).toHaveBeenCalledTimes(1)
	})

	it("hides the trial card when the account has no trial", () => {
		mocks.state = cloudState({ trialEnabled: false })

		render(<CloudSection />)

		expect(screen.queryByTestId("cloud-trial-card")).not.toBeInTheDocument()
	})

	it("hides a spent trial meter on Pro instead of showing a red 100% bar", () => {
		mocks.state = {
			...cloudState({
				trialEnabled: true,
				trialClaimed: true,
				trialGrantedCredits: 10,
				trialRemainingCredits: 0,
			}),
			plan: "pro",
		}

		render(<CloudSection />)

		expect(screen.queryByTestId("cloud-trial-card")).not.toBeInTheDocument()
		expect(screen.queryByTestId("trial-usage-meter")).not.toBeInTheDocument()
		// The paid meters and the add-on CTA stay.
		expect(screen.getByText("VdevAI Credits balance")).toBeInTheDocument()
	})

	it("renders the credit pack as a primary CTA with the aligned fallback copy", () => {
		mocks.state = { ...cloudState({ trialEnabled: false }), plan: "pro" }

		render(<CloudSection />)

		const cta = screen.getByRole("link", { name: /Buy \$10 Pack \(\+1,250 Credits\)/ })
		expect(cta).toHaveClass("vdev-brand-btn")
		expect(cta.getAttribute("href")).toContain("/usage?pack=10")
		expect(screen.getByText(/tasks seamlessly fall back to your free BYOK or local Ollama models/i)).toBeInTheDocument()
		expect(screen.queryByText(/until the sprint resets/i)).not.toBeInTheDocument()
		expect(screen.getByText(/Non-expiring add-ons, no sprint caps/i)).toBeInTheDocument()
	})

	it("explains a full shared pool without hiding the credit balance", () => {
		mocks.state = cloudState({
			trialEnabled: true,
			trialClaimed: true,
			trialGrantedCredits: 10,
			trialRemainingCredits: 6,
			trialDailyRemainingUsd: 0,
		})

		render(<CloudSection />)

		expect(screen.getByText("6 / 10 Credits")).toBeInTheDocument()
		expect(screen.getByText(/shared free pool is full/i)).toBeInTheDocument()
	})

	it("offers a manual plan refresh and explains a trailing upgrade", async () => {
		// Checkout finishes in the browser; the webhook applies the plan a moment
		// later, so the panel must offer a refresh instead of silently saying Free.
		mocks.state = cloudState({ trialEnabled: false })
		mocks.refresh.mockClear()

		render(<CloudSection />)

		expect(screen.getByTestId("cloud-plan-sync-hint")).toBeInTheDocument()
		screen.getByRole("button", { name: "Refresh plan" }).click()

		await Promise.resolve()
		expect(mocks.refresh).toHaveBeenCalledTimes(1)
	})

	it("hides the sync hint once the plan is paid", () => {
		mocks.state = { ...cloudState({ trialEnabled: false }), plan: "pro" }

		render(<CloudSection />)

		expect(screen.queryByTestId("cloud-plan-sync-hint")).not.toBeInTheDocument()
	})
})
