/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { WelcomeIdentity, welcomeDisplayName } from "../WelcomeIdentity"

describe("welcomeDisplayName", () => {
	it("uses the first name when the profile has one", () => {
		expect(welcomeDisplayName("Venkat M", "mvenkat.tvs@gmail.com")).toBe("Venkat")
	})

	it("falls back to the email local-part (GitHub profiles often have no name)", () => {
		expect(welcomeDisplayName("", "mvenkat.tvs@gmail.com")).toBe("mvenkat.tvs")
		expect(welcomeDisplayName(undefined, "mvenkat.tvs@gmail.com")).toBe("mvenkat.tvs")
	})

	it("returns undefined when there is no identity at all", () => {
		expect(welcomeDisplayName("", "")).toBeUndefined()
		expect(welcomeDisplayName(undefined, undefined)).toBeUndefined()
	})
})

describe("WelcomeIdentity", () => {
	it("greets a signed-in user and shows the account email + plan", () => {
		render(<WelcomeIdentity email="mvenkat.tvs@gmail.com" name="Venkat" plan="Free" signedIn={true} />)

		expect(screen.getByTestId("welcome-identity")).toBeInTheDocument()
		expect(screen.getByText(/Welcome, Venkat/)).toBeInTheDocument()
		expect(screen.getByText("Signed in as mvenkat.tvs@gmail.com")).toBeInTheDocument()
		expect(screen.getByText("Free")).toBeInTheDocument()
	})

	it("still greets when GitHub only gave an email", () => {
		render(<WelcomeIdentity email="mvenkat.tvs@gmail.com" plan="Free" signedIn={true} />)

		expect(screen.getByText(/Welcome, mvenkat\.tvs/)).toBeInTheDocument()
	})

	it("says so explicitly when signed out, instead of showing nothing", () => {
		render(<WelcomeIdentity signedIn={false} />)

		expect(screen.getByTestId("welcome-identity-signed-out")).toBeInTheDocument()
		expect(screen.getByText("Not signed in")).toBeInTheDocument()
		expect(screen.getByText(/Key Rotation keeps working/i)).toBeInTheDocument()
		expect(screen.queryByTestId("welcome-identity")).not.toBeInTheDocument()
	})
})
