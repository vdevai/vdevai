/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import McpView from "@/components/mcp/configuration/McpConfigurationView"
import SettingsView from "@/components/settings/SettingsView"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { Providers } from "@/Providers"
import { closeSettingsWindow } from "./extMessage"

/**
 * Standalone settings surface.
 *
 * Rendered in the dedicated editor-area `WebviewPanel` (`?view=settings`) instead
 * of the sidebar chat shell. It reuses `SettingsView` verbatim, so every option,
 * tab and RPC is identical — only the window it lives in is different, which is
 * what gives us the full editor width.
 */
export const SettingsWindow = ({ initialTargetSection }: { initialTargetSection?: string }) => (
	<Providers>
		<div className="vd-settings-window" data-vd="settings-window">
			<SettingsWindowRoutes initialTargetSection={initialTargetSection} />
		</div>
	</Providers>
)

/**
 * The window renders the settings surface, but "Manage MCP servers" inside it
 * flips extension state to `showMcp` — which the sidebar would normally render.
 * This window has no App shell, so without this branch the click did nothing.
 */
const SettingsWindowRoutes = ({ initialTargetSection }: { initialTargetSection?: string }) => {
	const { showMcp, mcpTab, closeMcpView, settingsTargetSection } = useExtensionState()

	if (showMcp) {
		return <McpView initialTab={mcpTab} onDone={closeMcpView} />
	}

	return <SettingsView onDone={closeSettingsWindow} targetSection={settingsTargetSection ?? initialTargetSection} />
}

export default SettingsWindow
