/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { useEffect, useState } from "react"

interface ChatPanelOpenMessage {
	type?: string
	open?: boolean
}

/**
 * Whether the chat is currently maximized into an editor-area panel.
 *
 * A maximized chat is a `WebviewPanel` in the editor area, and VS Code keeps the
 * sidebar webview alive next to it. Both render the same app, so the sidebar has
 * to know to show a "chat is open in the editor" card instead of a second copy of
 * the chat (two input boxes, two scroll positions, no way to tell them apart).
 *
 * The extension posts a plain, non-gRPC `chatPanelOpen` message on every toggle
 * and also injects `window.__VD_CHAT_PANEL_OPEN__` when it rebuilds the sidebar
 * HTML, so a re-created webview starts in the right state.
 */
export const useChatPanelOpen = (): boolean => {
	const [open, setOpen] = useState(() => Boolean(window.__VD_CHAT_PANEL_OPEN__))

	useEffect(() => {
		const onMessage = (event: MessageEvent) => {
			const message = event.data as ChatPanelOpenMessage | undefined
			if (message?.type === "chatPanelOpen") {
				setOpen(Boolean(message.open))
			}
		}
		window.addEventListener("message", onMessage)
		return () => window.removeEventListener("message", onMessage)
	}, [])

	return open
}

export default useChatPanelOpen
