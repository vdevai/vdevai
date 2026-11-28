/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { CloudProviderNotice } from "../CloudProviderNotice"
import { type CloudProviderAlignment, type CloudProviderState, resolveCloudProviderAlignment } from "../useCloudProviderState"

function cloudState(overrides: Partial<CloudProviderState> = {}): CloudProviderState {
	return {
		ready: true,
		status: "aligned",
		selectedProvider: "vdevai-cloud",
		selectedProviderLabel: "VdevAI Cloud (paid plans)",
		isCloudSelected: true,
		signedIn: true,
		plan: "pro",
		busy: false,
		startLogin: vi.fn(async () => undefined),
		switchToCloud: vi.fn(async () => undefined),
		openCloudSettings: vi.fn(),
		openProviderSettings: vi.fn(),
		openUpgradePage: vi.fn(),
		...overrides,
	} as CloudProviderState
}

describe("resolveCloudProviderAlignment", () => {
	const cases: Array<[Parameters<typeof resolveCloudProviderAlignment>[0], CloudProviderAlignment]> = [
		[{ ready: false, isCloudSelected: true, signedIn: false }, "checking"],
		[{ ready: true, isCloudSelected: true, signedIn: false }, "signin-required"],
		[{ ready: true, isCloudSelected: false, signedIn: true }, "not-using-cloud"],
		[{ ready: true, isCloudSelected: true, signedIn: true }, "aligned"],
		[{ ready: true, isCloudSelected: true, signedIn: true, planIsFree: true }, "cloud-needs-upgrade"],
		[{ ready: true, isCloudSelected: true, signedIn: true, planIsFree: false }, "aligned"],
		[{ ready: true, isCloudSelected: false, signedIn: false }, "aligned"],
	]

	it.each(cases)("resolves %o to %s", (input, expected) => {
		expect(resolveCloudProviderAlignment(input)).toBe(expected)
	})
})

describe("CloudProviderNotice", () => {
	it("offers signing in or changing the provider when Cloud is selected without a session", () => {
		const cloud = cloudState({
			status: "signin-required",
			signedIn: false,
			selectedProvider: "vdevai-cloud",
			selectedProviderLabel: "VdevAI Cloud (paid plans)",
		})

		render(<CloudProviderNotice cloud={cloud} />)

		expect(screen.getByText("Sign in or change your API provider")).toBeInTheDocument()
		expect(screen.getByText(/change your API provider under Settings → AI Providers/i)).toBeInTheDocument()
		expect(screen.getByText(/Tasks cannot run until one of these is done/i)).toBeInTheDocument()
		fireEvent.click(screen.getByText("Sign in to VdevAI Cloud"))
		expect(cloud.startLogin).toHaveBeenCalledTimes(1)
		fireEvent.click(screen.getByText("Change API provider"))
		expect(cloud.openProviderSettings).toHaveBeenCalledTimes(1)
	})

	it("points at the provider dropdown when rendered inside AI Providers", () => {
		const cloud = cloudState({
			status: "signin-required",
			signedIn: false,
			selectedProvider: "vdevai-cloud",
			selectedProviderLabel: "VdevAI Cloud (paid plans)",
		})

		render(<CloudProviderNotice cloud={cloud} context="settings" />)

		expect(screen.getByText(/choose a different API provider from the API Provider dropdown above/i)).toBeInTheDocument()
		expect(screen.queryByText("Change API provider")).not.toBeInTheDocument()
	})

	it("shows the device code while a Cloud login is pending", () => {
		const cloud = cloudState({
			status: "signin-required",
			signedIn: false,
			login: {
				deviceCode: "device-1",
				userCode: "ABCD-EFGH",
				verificationUri: "https://app.vdevai.com/device",
				verificationUriComplete: "https://app.vdevai.com/device?code=ABCD-EFGH",
				expiresIn: 600,
				interval: 5,
			},
		})

		render(<CloudProviderNotice cloud={cloud} />)

		expect(screen.getByText("ABCD-EFGH")).toBeInTheDocument()
		expect(screen.getByText("Open sign-in page")).toBeInTheDocument()
	})

	it("lets a chat user dismiss the sign-in notice but keeps it in settings", () => {
		const cloud = cloudState({
			status: "signin-required",
			signedIn: false,
			selectedProvider: "vdevai-cloud",
			selectedProviderLabel: "VdevAI Cloud (paid plans)",
		})

		const { unmount } = render(<CloudProviderNotice cloud={cloud} />)
		fireEvent.click(screen.getByLabelText("Dismiss"))
		expect(screen.queryByTestId("cloud-provider-signin-required")).not.toBeInTheDocument()
		unmount()

		render(<CloudProviderNotice cloud={cloud} context="settings" />)
		expect(screen.getByTestId("cloud-provider-signin-required")).toBeInTheDocument()
		expect(screen.queryByLabelText("Dismiss")).not.toBeInTheDocument()
	})

	it("warns when the user is signed in but another provider is selected", () => {
		const cloud = cloudState({
			status: "not-using-cloud",
			selectedProvider: "anthropic",
			selectedProviderLabel: "Anthropic",
			email: "user@example.com",
		})

		render(<CloudProviderNotice cloud={cloud} />)

		expect(screen.getByText("Signed in, but not using VdevAI Cloud")).toBeInTheDocument()
		expect(screen.getByText(/Tasks will use Anthropic/i)).toBeInTheDocument()
		fireEvent.click(screen.getByText("Use VdevAI Cloud"))
		expect(cloud.switchToCloud).toHaveBeenCalledTimes(1)
	})

	it("renders nothing when the provider and session are aligned", () => {
		const { container } = render(<CloudProviderNotice cloud={cloudState()} />)
		expect(container).toBeEmptyDOMElement()
	})

	it("renders nothing while the session is still being checked", () => {
		const { container } = render(<CloudProviderNotice cloud={cloudState({ ready: false, status: "checking" })} />)
		expect(container).toBeEmptyDOMElement()
	})

	it("upsells Cloud routing instead of nagging when a Free user keeps Key Rotation", () => {
		const cloud = cloudState({
			status: "not-using-cloud",
			plan: "free",
			selectedProvider: "vdevai-key-rotation",
			selectedProviderLabel: "VdevAI Key Rotation",
			email: "free@example.com",
		})

		render(<CloudProviderNotice cloud={cloud} />)

		expect(screen.getByText("You're on the Free plan — Key Rotation is active")).toBeInTheDocument()
		expect(screen.getByText(/that works and costs nothing/i)).toBeInTheDocument()
		fireEvent.click(screen.getByText("Upgrade for Cloud routing"))
		expect(cloud.openUpgradePage).toHaveBeenCalledTimes(1)
		// A Free user must not be pushed into a provider switch they did not ask for.
		expect(screen.queryByText("Use VdevAI Cloud")).not.toBeInTheDocument()
	})

	it("shows the active trial and links to the plan page instead of a dead CTA", () => {
		const cloud = cloudState({
			status: "trial-active",
			plan: "free",
			isCloudSelected: true,
			selectedProvider: "vdevai-cloud",
			selectedProviderLabel: "VdevAI Cloud (paid plans)",
			trial: {
				enabled: true,
				claimed: true,
				grantedCredits: 10,
				remainingCredits: 10,
				dailyRemainingUsd: 0.03,
				contextCapTokens: 64_000,
			},
		})

		render(<CloudProviderNotice cloud={cloud} />)

		expect(screen.getByText("Free trial active — 10 VdevAI Credits")).toBeInTheDocument()
		expect(screen.getByText(/10 of 10 credits left/i)).toBeInTheDocument()
		// Cloud is already selected here, so offering "Use VdevAI Cloud" was a no-op.
		expect(screen.queryByText("Use VdevAI Cloud")).not.toBeInTheDocument()
		fireEvent.click(screen.getByText("Open Plan & Usage"))
		expect(cloud.openCloudSettings).toHaveBeenCalledTimes(1)
	})

	it("surfaces why a trial claim was refused", () => {
		const cloud = cloudState({
			status: "trial-available",
			plan: "free",
			isCloudSelected: true,
			selectedProvider: "vdevai-cloud",
			error: "Free trial credits need a GitHub account at least 30 days old.",
			trial: {
				enabled: true,
				claimed: false,
				grantedCredits: 0,
				remainingCredits: 0,
				dailyRemainingUsd: 0,
				contextCapTokens: 64_000,
			},
		})

		render(<CloudProviderNotice cloud={cloud} />)

		expect(screen.getByTestId("cloud-provider-trial-available")).toBeInTheDocument()
		// The refusal reason is shown verbatim (the body copy also mentions the age rule).
		expect(screen.getAllByText(/at least 30 days old/i).length).toBeGreaterThan(0)
	})

	it("asks a Free user to upgrade when VdevAI Cloud is the selected provider", () => {
		const cloud = cloudState({
			status: "cloud-needs-upgrade",
			plan: "free",
			isCloudSelected: true,
			selectedProvider: "vdevai-cloud",
			selectedProviderLabel: "VdevAI Cloud (paid plans)",
			email: "free@example.com",
		})

		render(<CloudProviderNotice cloud={cloud} />)

		expect(screen.getByText("VdevAI Cloud needs a paid plan")).toBeInTheDocument()
		fireEvent.click(screen.getByText("See plans & upgrade"))
		expect(cloud.openUpgradePage).toHaveBeenCalledTimes(1)
	})

	it("is dismissible in chat but not in settings", () => {
		const cloud = cloudState({
			status: "not-using-cloud",
			plan: "pro",
			selectedProvider: "anthropic",
			selectedProviderLabel: "Anthropic",
			email: "paid@example.com",
		})

		const { unmount } = render(<CloudProviderNotice cloud={cloud} />)
		fireEvent.click(screen.getByLabelText("Dismiss"))
		expect(screen.queryByText("Signed in, but not using VdevAI Cloud")).not.toBeInTheDocument()
		unmount()

		render(<CloudProviderNotice cloud={cloud} context="settings" />)
		expect(screen.getByText("Signed in, but not using VdevAI Cloud")).toBeInTheDocument()
		expect(screen.queryByLabelText("Dismiss")).not.toBeInTheDocument()
	})
})
