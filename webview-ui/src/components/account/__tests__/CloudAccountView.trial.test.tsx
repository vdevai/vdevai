/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
	navigateToSettings: vi.fn(),
	state: {} as Record<string, any>,
}))

vi.mock("@/context/ExtensionStateContext", () => ({
	useExtensionState: () => ({ navigateToSettings: mocks.navigateToSettings, mode: "act", apiConfiguration: {} }),
}))

vi.mock("@/custom/cloud/useCloud", () => ({
	useCloud: () => ({
		state: mocks.state,
		plans: [],
		busy: false,
		error: undefined,
		startLogin: vi.fn(),
		signOut: vi.fn(),
		createPortal: vi.fn(),
		claimTrial: vi.fn(),
	}),
}))

import { CloudAccountView } from "../CloudAccountView"

function signedInState(usage: Record<string, any>) {
	return {
		signedIn: true,
		email: "mvenkat.tvs@gmail.com",
		name: "Venkat",
		plan: "free",
		usage: {
			plan: "free",
			fiveHour: { percent: 0, requests: 0, usedUsd: 0, limitUsd: 0, remainingUsd: 0, resetAt: "" },
			monthly: { percent: 0, requests: 0, usedUsd: 0, limitUsd: 0, remainingUsd: 0, resetAt: "" },
			...usage,
		},
	}
}

describe("CloudAccountView free-plan usage", () => {
	it("shows allotted, used and left free credits with a progress meter", () => {
		mocks.state = signedInState({
			trialEnabled: true,
			trialClaimed: true,
			trialGrantedCredits: 10,
			trialRemainingCredits: 6,
			trialDailyRemainingUsd: 0.03,
		})

		render(<CloudAccountView />)

		expect(screen.getByTestId("trial-usage-meter")).toBeInTheDocument()
		expect(screen.getByText("6 / 10 Credits")).toBeInTheDocument()
		expect(screen.getByText("4 used · 6 left")).toBeInTheDocument()
		expect(screen.getByText("40% used · never reset")).toBeInTheDocument()
		// Free plan: the empty sprint meters are replaced by the credit meter.
		expect(screen.queryByText("5-hour sprint")).not.toBeInTheDocument()
		expect(screen.getByText("View plans")).toBeInTheDocument()
	})

	it("explains that the free credits are used up and points at Pro", () => {
		mocks.state = signedInState({
			trialEnabled: true,
			trialClaimed: true,
			trialGrantedCredits: 10,
			trialRemainingCredits: 0,
		})

		render(<CloudAccountView />)

		expect(screen.getByTestId("trial-used-up")).toBeInTheDocument()
		expect(screen.getByText(/All 10 free credits are used up/i)).toBeInTheDocument()
		expect(screen.getByText(/Upgrade to Pro/i)).toBeInTheDocument()
	})

	it("keeps the sprint meters for paid plans", () => {
		mocks.state = { ...signedInState({ trialEnabled: false }), plan: "pro" }

		render(<CloudAccountView />)

		expect(screen.getByText("5-hour sprint")).toBeInTheDocument()
		expect(screen.queryByTestId("trial-usage-meter")).not.toBeInTheDocument()
	})
})
