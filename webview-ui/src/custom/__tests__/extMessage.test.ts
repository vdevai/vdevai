/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { describe, expect, it, vi } from "vitest"

const { postMessage } = vi.hoisted(() => ({ postMessage: vi.fn() }))

vi.mock("@/config/platform.config", () => ({
	PLATFORM_CONFIG: { postMessage },
}))

import { openSettingsWindow } from "../extMessage"

describe("openSettingsWindow", () => {
	it("passes the requested settings tab to the extension host", () => {
		openSettingsWindow("api-config")

		expect(postMessage).toHaveBeenLastCalledWith({
			type: "openSettingsPanel",
			targetSection: "api-config",
		})
	})

	it("opens Settings without a target when none is requested", () => {
		openSettingsWindow()

		expect(postMessage).toHaveBeenLastCalledWith({ type: "openSettingsPanel" })
	})
})
