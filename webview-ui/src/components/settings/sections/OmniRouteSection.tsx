/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { VSCodeCheckbox } from "@vscode/webview-ui-toolkit/react"
import Section from "@/components/settings/Section"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { UI_BRAND } from "@/custom/brand"
import { useOmniRoute } from "@/custom/omniroute/useOmniRoute"
import { KeyRotationBoard } from "@/custom/onboarding/KeyRotationBoard"
import { updateSetting } from "../utils/settingsHandlers"

interface Props {
	renderSectionHeader: (tabId: string) => JSX.Element | null
}

/**
 * Tier-1 providers: paste keys, verify tool support, and own the failover order.
 *
 * The same `KeyRotationBoard` used by onboarding is embedded here, so the drag
 * order a user sets at first run is the one they see (and can change) in
 * Settings — one component, one source of truth, no second implementation.
 */
export const OmniRouteSection = ({ renderSectionHeader }: Props) => {
	const { keys, maxApiKeys, error } = useOmniRoute()
	const { ollamaEnabled, failoverRetryCount } = useExtensionState() as any

	return (
		<div>
			{renderSectionHeader("omniroute")}
			<Section>
				<div className="flex flex-col gap-3 px-1">
					<div className="flex items-center justify-between gap-2">
						<span className="font-medium">
							{keys.length > 0
								? `${keys.length} key${keys.length === 1 ? "" : "s"} in rotation`
								: ollamaEnabled === true
									? "Ollama only (no keys)"
									: "Chat-only (no keys)"}
						</span>
						<span className="text-xs opacity-70">
							{maxApiKeys < 0 ? "Unlimited keys" : `Up to ${maxApiKeys}`} · tool-capable models only
						</span>
					</div>
					{error && <p className="text-xs text-red-400">{error}</p>}

					<KeyRotationBoard variant="settings" />

					<div className="flex flex-col gap-2 mt-1">
						<div className="rounded-md border border-(--vscode-panel-border) p-2.5">
							<div className="text-xs font-medium">Auto-failover is always on</div>
							<p className="text-xs text-description mt-1 mb-0">
								VdevAI moves to the next ready key as soon as one hits a rate limit or times out.
							</p>
							<label className="flex items-center justify-between gap-2 text-xs mt-2">
								<span>Attempts per key before switching</span>
								<select
									className="text-xs bg-transparent border border-(--vscode-panel-border) rounded px-1.5 py-1"
									onChange={(e) => updateSetting("failoverRetryCount" as never, Number(e.target.value))}
									value={Number(failoverRetryCount ?? 3)}>
									<option value={1}>1 — switch immediately</option>
									<option value={2}>2 — one retry</option>
									<option value={3}>3 — two retries</option>
								</select>
							</label>
							<p className="text-xs text-description mt-1 mb-0">
								This limit is per key. If every key fails, the whole request is retried up to 3 times.
							</p>
						</div>
						<VSCodeCheckbox
							checked={ollamaEnabled === true}
							onChange={(e: any) => updateSetting("ollamaEnabled" as never, e.target.checked)}>
							Use local Ollama as last fallback (offline; needs Ollama installed, slow without a GPU)
						</VSCodeCheckbox>
					</div>

					<p className="vd-trust-note">
						<span className="vd-trust-dot" />
						<span>
							<strong>Your keys never leave this machine.</strong> They are encrypted at rest, checked before
							saving, and only ever sent to the provider you picked — never to {UI_BRAND.displayName}. Only
							tool-capable models are used, so edits work on the first prompt.
						</span>
					</p>
				</div>
			</Section>
		</div>
	)
}

export default OmniRouteSection
