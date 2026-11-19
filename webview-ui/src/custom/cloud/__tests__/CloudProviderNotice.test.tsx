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
		...overrides,
	} as CloudProviderState
}

describe("resolveCloudProviderAlignment", () => {
	const cases: Array<[Parameters<typeof resolveCloudProviderAlignment>[0], CloudProviderAlignment]> = [
		[{ ready: false, isCloudSelected: true, signedIn: false }, "checking"],
		[{ ready: true, isCloudSelected: true, signedIn: false }, "signin-required"],
		[{ ready: true, isCloudSelected: false, signedIn: true }, "not-using-cloud"],
		[{ ready: true, isCloudSelected: true, signedIn: true }, "aligned"],
		[{ ready: true, isCloudSelected: false, signedIn: false }, "aligned"],
	]

	it.each(cases)("resolves %o to %s", (input, expected) => {
		expect(resolveCloudProviderAlignment(input)).toBe(expected)
	})
})

describe("CloudProviderNotice", () => {
	it("asks the user to sign in when Cloud is selected without a session", () => {
		const cloud = cloudState({
			status: "signin-required",
			signedIn: false,
			selectedProvider: "vdevai-cloud",
			selectedProviderLabel: "VdevAI Cloud (paid plans)",
		})

		render(<CloudProviderNotice cloud={cloud} />)

		expect(screen.getByText("Sign in to use VdevAI Cloud")).toBeInTheDocument()
		expect(screen.getByText(/without a session the Cloud provider cannot run/i)).toBeInTheDocument()
		fireEvent.click(screen.getByText("Sign in to VdevAI Cloud"))
		expect(cloud.startLogin).toHaveBeenCalledTimes(1)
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
})
