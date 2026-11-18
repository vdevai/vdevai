/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { VSCodeButton } from "@vscode/webview-ui-toolkit/react"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { useOmniRoute } from "@/custom/omniroute/useOmniRoute"

/**
 * VdevAI Key Rotation provider form.
 *
 * Rotation is native: no model picker is required (each key resolves its own
 * tool-capable model) and no gateway URL is needed. Configuration lives in the
 * AI Key Rotation tab.
 */
export const OmniRouteProvider = () => {
	const { keys } = useOmniRoute()
	const { navigateToSettings } = useExtensionState()

	return (
		<div className="flex flex-col gap-2">
			<div className="flex items-center justify-between gap-2">
				<span className="text-xs opacity-80">
					{keys.length > 0
						? `${keys.length} key${keys.length === 1 ? "" : "s"} in rotation`
						: "No keys in rotation yet"}
				</span>
				<VSCodeButton appearance="secondary" onClick={() => navigateToSettings("omniroute")}>
					Manage keys
				</VSCodeButton>
			</div>
			<p className="text-xs m-0 text-description">
				VdevAI automatically picks a tool-capable model for each key, so there is no model to choose and no gateway URL to
				configure.
			</p>
			<p className="text-xs m-0 text-description">
				When a key hits a rate limit, rotation immediately moves to the next ready key. Keys, order and retry speed live
				in <strong>Settings → AI Key Rotation</strong>.
			</p>
		</div>
	)
}

export default OmniRouteProvider
