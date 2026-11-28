/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { act, renderHook } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"
import { useChatPanelOpen } from "../useChatPanelOpen"

function postChatPanelMessage(open: boolean) {
	act(() => {
		window.dispatchEvent(new MessageEvent("message", { data: { type: "chatPanelOpen", open } }))
	})
}

describe("useChatPanelOpen", () => {
	afterEach(() => {
		window.__VD_CHAT_PANEL_OPEN__ = undefined
	})

	it("starts closed in the sidebar", () => {
		const { result } = renderHook(() => useChatPanelOpen())
		expect(result.current).toBe(false)
	})

	it("starts open when the extension injected the flag", () => {
		window.__VD_CHAT_PANEL_OPEN__ = true
		const { result } = renderHook(() => useChatPanelOpen())
		expect(result.current).toBe(true)
	})

	it("follows the extension while the panel is opened and closed", () => {
		const { result } = renderHook(() => useChatPanelOpen())

		postChatPanelMessage(true)
		expect(result.current).toBe(true)

		postChatPanelMessage(false)
		expect(result.current).toBe(false)
	})

	it("ignores unrelated webview messages", () => {
		const { result } = renderHook(() => useChatPanelOpen())

		act(() => {
			window.dispatchEvent(new MessageEvent("message", { data: { type: "grpc_response", grpc_response: {} } }))
			window.dispatchEvent(new MessageEvent("message", { data: null }))
		})

		expect(result.current).toBe(false)
	})
})
