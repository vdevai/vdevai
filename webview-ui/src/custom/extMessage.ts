/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { PLATFORM_CONFIG } from "@/config/platform.config"

/**
 * Plain (non-gRPC) messages between the webview and the extension host.
 * Used for window chrome actions — opening/closing the settings popout — that
 * have nothing to do with a protobus service.
 */
export const openSettingsWindow = (targetSection?: string) =>
	PLATFORM_CONFIG.postMessage({ type: "openSettingsPanel", ...(targetSection ? { targetSection } : {}) })

export const closeSettingsWindow = () => PLATFORM_CONFIG.postMessage({ type: "closeSettingsPanel" })

/**
 * Maximize / restore the chat. The extension decides which way to toggle: with
 * no editor panel open it opens one, otherwise it closes it and the chat comes
 * back to the sidebar.
 */
export const toggleChatWindow = () => PLATFORM_CONFIG.postMessage({ type: "toggleChatPanel" })
